"use strict";
// Preflight native allocations before JS allocates, including extracted/bound methods.
const identities = new WeakMap(),
  bindings = new WeakMap();
for (const [kind, proto] of [
  ["string", String.prototype],
  ["array", Array.prototype],
  ["regexp", RegExp.prototype],
]) {
  for (const key of Object.getOwnPropertyNames(proto)) {
    const d = Object.getOwnPropertyDescriptor(proto, key);
    if (d && typeof d.value === "function" && key !== "constructor")
      identities.set(d.value, { kind, key });
  }
}
function original(fn) {
  return (
    (typeof fn === "function" &&
      Object.getOwnPropertyDescriptor(fn, "__original")?.value) ||
    fn
  );
}
function create(globals, options = {}) {
  const guarded = new WeakSet();
  for (const name of ["Array", "JSON", "Object", "String"])
    for (const key of Object.keys(globals[name] || {})) {
      const fn = globals[name][key];
      if (typeof fn === "function")
        identities.set(original(fn), {
          kind: name.toLowerCase() + "Static",
          key,
        });
    }
  const limit = Math.min(Number(options.maxMemory) || 67108864, 67108864),
    step = Math.min(limit, 16777216);
  let used = 0;
  function deny() {
    throw new RangeError(
      "SafeScript: estimated memory limit exceeded (native allocation budget)",
    );
  }
  function reserve(bytes) {
    if (
      !Number.isFinite(bytes) ||
      bytes < 0 ||
      bytes > step ||
      used + bytes > limit
    )
      deny();
    used += bytes;
  }
  function size(value, seen = new Set()) {
    if (typeof value === "string") {
      if (value.length * 2 > step) deny();
      return value.length * 2 + 40;
    }
    if (!value || typeof value !== "object") return 16;
    if (seen.has(value)) return 0;
    seen.add(value);
    let count = Array.isArray(value) ? value.length * 8 + 64 : 64;
    if (count > step) deny();
    const keys = Object.keys(value);
    if (keys.length > step / 32) deny();
    for (const key of keys) {
      const d = Object.getOwnPropertyDescriptor(value, key);
      if (!d || !("value" in d))
        throw new TypeError("SafeScript: native calls cannot invoke accessors");
      count += key.length * 2 + size(d.value, seen);
      if (count > step) deny();
    }
    return count;
  }
  function normalize(fn, receiver, args) {
    for (let i = 0; i < 16; i++) {
      fn = original(fn);
      const bound = bindings.get(fn);
      if (bound) {
        args = bound.args.concat(args);
        receiver = bound.receiver;
        fn = bound.fn;
        continue;
      }
      if (fn === Function.prototype.call && typeof receiver === "function") {
        fn = receiver;
        receiver = args[0];
        args = args.slice(1);
        continue;
      }
      if (fn === Function.prototype.apply && typeof receiver === "function") {
        const list = args[1] || [];
        if (!Array.isArray(list) || list.length > 4096) deny();
        fn = receiver;
        receiver = args[0];
        args = list;
        continue;
      }
      return { fn, receiver, args, identity: identities.get(fn) };
    }
    throw new RangeError("SafeScript: native binding depth exceeded");
  }
  function expandedSize(value, cache = new Map(), stack = new Set()) {
    if (typeof value === "string") {
      const bytes = value.length * 12 + 16;
      if (bytes > step) deny();
      return bytes;
    }
    if (!value || typeof value !== "object") return 32;
    if (stack.has(value))
      throw new TypeError(
        "SafeScript: cyclic native serialization is not supported",
      );
    if (cache.has(value)) return cache.get(value);
    stack.add(value);
    let bytes = 64;
    for (const key of Object.keys(value)) {
      const d = Object.getOwnPropertyDescriptor(value, key);
      if (!d || !("value" in d))
        throw new TypeError("SafeScript: native calls cannot invoke accessors");
      bytes += key.length * 12 + expandedSize(d.value, cache, stack);
      if (bytes > step) deny();
    }
    stack.delete(value);
    cache.set(value, bytes);
    return bytes;
  }
  function flatSize(array, depth, cache = new Map(), stack = new Set()) {
    if (stack.has(array))
      throw new TypeError(
        "SafeScript: cyclic array flattening is not supported",
      );
    const prior = cache.get(array);
    if (prior && prior.depth === depth) return prior.count;
    stack.add(array);
    let count = 0;
    for (const value of array) {
      count +=
        Array.isArray(value) && depth > 0
          ? flatSize(value, depth - 1, cache, stack)
          : 1;
      if (count > 100000 || count * 8 > step) deny();
    }
    stack.delete(array);
    cache.set(array, { depth, count });
    return count;
  }
  function preflight(call) {
    const { identity: id, receiver: r, args: a } = call;
    if (!id) return;
    const key = id.key;
    let bytes = 0;
    if (id.kind === "arrayStatic" && key === "from") {
      const input = a[0];
      const n =
        input == null
          ? 0
          : typeof input === "string" || Array.isArray(input)
            ? input.length
            : input instanceof Set || input instanceof Map
              ? input.size
              : Object.getOwnPropertyDescriptor(input, "length")?.value || 0;
      if (
        typeof n !== "number" ||
        !Number.isFinite(n) ||
        n < 0 ||
        n > Math.min(step / 8, 100000)
      )
        deny();
      bytes = 64 + Math.floor(n) * 8;
    } else if (id.kind === "arrayStatic" && key === "of")
      bytes = 64 + a.length * 8;
    else if (id.kind === "string" && typeof r === "string") {
      size(r);
      for (const v of a) if (typeof v === "string") size(v);
      if (key === "repeat")
        bytes = 40 + r.length * 2 * Math.max(0, Number(a[0]) || 0);
      else if (key === "padStart" || key === "padEnd")
        bytes = 40 + Math.max(r.length, Number(a[0]) || 0) * 2;
      else if (key === "concat")
        bytes =
          40 + 2 * (r.length + a.reduce((n, v) => n + String(v).length, 0));
      else if (key === "replace" || key === "replaceAll")
        bytes =
          64 +
          2 *
            (r.length + 1) *
            (typeof a[1] === "string" ? Math.max(1, a[1].length) : 1);
      else if (key === "split")
        bytes =
          64 +
          Math.min(
            r.length + 1,
            a[1] === undefined ? r.length + 1 : Number(a[1]) >>> 0,
          ) *
            8 +
          2 * r.length;
      else if (
        [
          "slice",
          "substring",
          "substr",
          "trim",
          "trimStart",
          "trimEnd",
          "toUpperCase",
          "toLowerCase",
          "normalize",
          "match",
          "matchAll",
        ].includes(key)
      )
        bytes = 64 + r.length * 8;
    } else if (id.kind === "array" && Array.isArray(r)) {
      if (r.length > Math.min(step / 8, 100000)) deny();
      if (["push", "unshift"].includes(key)) bytes = a.length * 8;
      else if (key === "splice")
        bytes = 64 + (r.length + Math.max(0, a.length - 2)) * 8;
      else if (key === "concat")
        bytes =
          64 +
          (r.length +
            a.reduce((n, v) => n + (Array.isArray(v) ? v.length : 1), 0)) *
            8;
      else if (key === "flat")
        bytes = 64 + flatSize(r, a[0] === undefined ? 1 : Number(a[0])) * 8;
      else if (key === "sort" && r.length > 10000) deny();
      else if (key === "join")
        bytes =
          64 +
          expandedSize(r) +
          r.length * Math.max(1, String(a[0] ?? ",").length) * 2;
      else if (
        [
          "map",
          "filter",
          "slice",
          "flat",
          "flatMap",
          "sort",
          "reverse",
          "fill",
          "copyWithin",
        ].includes(key)
      )
        bytes = 64 + r.length * 8;
    } else if (id.kind === "jsonStatic") {
      if (key === "parse") {
        if (typeof a[0] !== "string")
          throw new TypeError("SafeScript: JSON input must be a string");
        bytes = 64 + a[0].length * 16;
      } else bytes = 64 + expandedSize(a[0]);
    } else if (
      id.kind === "objectStatic" &&
      ["keys", "values", "entries", "getOwnPropertyNames", "assign"].includes(
        key,
      )
    )
      bytes = 64 + size(a[0]) * 2;
    if (id.kind === "objectStatic" && key === "assign")
      for (const source of a.slice(1)) {
        bytes += size(source);
        if (Array.isArray(a[0]) && source && Object.hasOwn(source, "length")) {
          const length = Object.getOwnPropertyDescriptor(
            source,
            "length",
          ).value;
          if (Number(length) > step / 8) deny();
        }
      }
    if (bytes) reserve(bytes);
  }
  function descriptor(call) {
    const { identity: id, receiver, args } = call;
    if (!id) return null;
    if (
      id.kind === "string" &&
      typeof receiver === "string" &&
      !args.some((x) => typeof x === "function")
    )
      return {
        kind: "string",
        method: id.key,
        receiver,
        args,
        regexArguments: args.flatMap((value, index) =>
          value instanceof RegExp
            ? [{ index, lastIndex: value.lastIndex }]
            : [],
        ),
      };
    if (
      id.kind === "regexp" &&
      receiver instanceof RegExp &&
      ["exec", "test"].includes(id.key)
    )
      return {
        kind: "regexp",
        method: id.key,
        source: receiver.source,
        flags: receiver.flags,
        lastIndex: receiver.lastIndex,
        args,
      };
    if (id.kind === "jsonStatic" && !args.some((x) => typeof x === "function"))
      return { kind: "json", method: id.key, args };
    return null;
  }
  return {
    reserve,
    size,
    preflight,
    normalize,
    invoke: function invoke(fn, receiver, args, fallback) {
      // These static wrappers also protect direct/extracted function calls.
      if (guarded.has(original(fn))) return fallback();
      if (fn === Function.prototype.bind && typeof receiver === "function") {
        const resolved = normalize(receiver, args[0], args.slice(1));
        if (resolved.identity) {
          const result = function () {
            const all = resolved.args.concat(Array.from(arguments));
            return invoke(resolved.fn, resolved.receiver, all, () =>
              resolved.fn.apply(resolved.receiver, all),
            );
          };
          bindings.set(result, resolved);
          return result;
        }
      }
      const call = normalize(fn, receiver, args);
      preflight(call);
      if (
        options.nativeExecutor &&
        call.identity &&
        ["string", "jsonStatic"].includes(call.identity.kind) &&
        call.args.some((value) => typeof value === "function")
      )
        throw new TypeError(
          "SafeScript: callbacks are not supported in protected string or JSON operations",
        );
      const request = options.nativeExecutor && descriptor(call);
      if (request) {
        size(request);
        return options
          .nativeExecutor(request, { maxBytes: step })
          .then((response) => {
            size(response.value);
            if (call.receiver instanceof RegExp)
              call.receiver.lastIndex = response.lastIndex;
            for (const entry of response.regexArguments || [])
              if (call.args[entry.index] instanceof RegExp)
                call.args[entry.index].lastIndex = entry.lastIndex;
            return response.value;
          });
      }
      return fallback();
    },
    guard(fn, receiver) {
      const wrapped = function () {
        const args = Array.from(arguments);
        return thisBudget.invoke(fn, receiver, args, () =>
          fn.apply(receiver, args),
        );
      };
      const thisBudget = this;
      guarded.add(wrapped);
      return wrapped;
    },
    checkWrite(object, key, value) {
      if (
        Array.isArray(object) &&
        (key === "length" || /^\d+$/.test(String(key)))
      ) {
        const n = key === "length" ? Number(value) : Number(key) + 1;
        if (n > object.length) reserve((n - object.length) * 8);
      }
    },
    get used() {
      return used;
    },
  };
}
exports.create = create;
