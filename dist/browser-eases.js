import { easeAt } from "./math/ease.js";
import { ETweenEase } from "./types/index.js";
const fromEnum = (ease) => {
    return (t) => easeAt(ease, t);
};
const linear = (t) => t;
const inQuad = fromEnum(ETweenEase.InQuadratic);
const outQuad = fromEnum(ETweenEase.OutQuadratic);
const inOutQuad = fromEnum(ETweenEase.InOutQuadratic);
const inCubic = fromEnum(ETweenEase.InCubic);
const outCubic = fromEnum(ETweenEase.OutCubic);
const inOutCubic = fromEnum(ETweenEase.InOutCubic);
const inQuart = fromEnum(ETweenEase.InQuartic);
const outQuart = fromEnum(ETweenEase.OutQuartic);
const inOutQuart = fromEnum(ETweenEase.InOutQuartic);
const inQuint = fromEnum(ETweenEase.InQuintic);
const outQuint = fromEnum(ETweenEase.OutQuintic);
const inOutQuint = fromEnum(ETweenEase.InOutQuintic);
const inSine = fromEnum(ETweenEase.InSinusoidal);
const outSine = fromEnum(ETweenEase.OutSinusoidal);
const inOutSine = fromEnum(ETweenEase.InOutSinusoidal);
const inCirc = fromEnum(ETweenEase.InCircular);
const outCirc = fromEnum(ETweenEase.OutCircular);
const inOutCirc = fromEnum(ETweenEase.InOutCircular);
const inExpo = (t) => {
    if (t === 0 || t === 1)
        return t;
    return 2 ** (10 * t - 10);
};
const outExpo = (t) => {
    if (t === 0 || t === 1)
        return t;
    return 1 - 2 ** (-10 * t);
};
const inOutExpo = (t) => {
    if (t === 0 || t === 1)
        return t;
    if (t < 0.5)
        return 2 ** (20 * t - 10) / 2;
    return (2 - 2 ** (-20 * t + 10)) / 2;
};
const inBounce = fromEnum(ETweenEase.InBounce);
const outBounce = fromEnum(ETweenEase.OutBounce);
const inOutBounce = fromEnum(ETweenEase.InOutBounce);
function createInBack(overshoot = 1.7) {
    const c3 = overshoot + 1;
    return (t) => c3 * t * t * t - overshoot * t * t;
}
function createOutBack(overshoot = 1.7) {
    const c3 = overshoot + 1;
    return (t) => {
        const u = t - 1;
        return 1 + c3 * u * u * u + overshoot * u * u;
    };
}
function createInOutBack(overshoot = 1.7) {
    const c2 = overshoot;
    return (t) => {
        if (t < 0.5) {
            const u = 2 * t;
            return (u * u * ((c2 + 1) * u - c2)) / 2;
        }
        const u = 2 * t - 2;
        return (u * u * ((c2 + 1) * u + c2) + 2) / 2;
    };
}
function elasticParams(amplitude, period) {
    const a = Number.isFinite(amplitude) && amplitude >= 1 ? amplitude : 1;
    const p = Number.isFinite(period) && period > 0 ? period : 0.3;
    const frequency = (2 * Math.PI) / p;
    const shift = (p / (2 * Math.PI)) * Math.asin(1 / a);
    return { amplitude: a, shift, frequency };
}
function createInElastic(amplitude = 1, period = 0.3) {
    const { amplitude: a, shift, frequency } = elasticParams(amplitude, period);
    return (t) => {
        if (t === 0 || t === 1)
            return t;
        return -(a * 2 ** (10 * t - 10) * Math.sin((t - 1 - shift) * frequency));
    };
}
function createOutElastic(amplitude = 1, period = 0.3) {
    const { amplitude: a, shift, frequency } = elasticParams(amplitude, period);
    return (t) => {
        if (t === 0 || t === 1)
            return t;
        return a * 2 ** (-10 * t) * Math.sin((t - shift) * frequency) + 1;
    };
}
function createInOutElastic(amplitude = 1, period = 0.3) {
    const easeIn = createInElastic(amplitude, period);
    const easeOut = createOutElastic(amplitude, period);
    return (t) => {
        if (t === 0 || t === 1)
            return t;
        if (t < 0.5)
            return easeIn(2 * t) / 2;
        return easeOut(2 * t - 1) / 2 + 0.5;
    };
}
export const eases = {
    linear,
    inQuad,
    outQuad,
    inOutQuad,
    inCubic,
    outCubic,
    inOutCubic,
    inQuart,
    outQuart,
    inOutQuart,
    inQuint,
    outQuint,
    inOutQuint,
    inSine,
    outSine,
    inOutSine,
    inCirc,
    outCirc,
    inOutCirc,
    inExpo,
    outExpo,
    inOutExpo,
    inBounce,
    outBounce,
    inOutBounce,
    inBack: createInBack,
    outBack: createOutBack,
    inOutBack: createInOutBack,
    inElastic: createInElastic,
    outElastic: createOutElastic,
    inOutElastic: createInOutElastic,
};
const directEases = {
    linear,
    inQuad,
    outQuad,
    inOutQuad,
    inCubic,
    outCubic,
    inOutCubic,
    inQuart,
    outQuart,
    inOutQuart,
    inQuint,
    outQuint,
    inOutQuint,
    inSine,
    outSine,
    inOutSine,
    inCirc,
    outCirc,
    inOutCirc,
    inExpo,
    outExpo,
    inOutExpo,
    inBounce,
    outBounce,
    inOutBounce,
};
const defaultFactories = {
    inBack: () => createInBack(),
    outBack: () => createOutBack(),
    inOutBack: () => createInOutBack(),
    inElastic: () => createInElastic(),
    outElastic: () => createOutElastic(),
    inOutElastic: () => createInOutElastic(),
};
const NUMBER_SOURCE = String.raw `[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
const BACK_PATTERN = new RegExp(String.raw `^(in|out|inOut)Back\s*\(\s*(?:(${NUMBER_SOURCE})\s*)?\)$`);
const ELASTIC_PATTERN = new RegExp(String.raw `^(in|out|inOut)Elastic\s*\(\s*(?:(${NUMBER_SOURCE})(?:\s*,\s*(${NUMBER_SOURCE}))?\s*)?\)$`);
function asVariant(value) {
    if (value === "in" || value === "out" || value === "inOut")
        return value;
    return undefined;
}
function parseOptionalNumber(value) {
    if (value === undefined)
        return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}
function makeBack(variant, overshoot) {
    switch (variant) {
        case "in":
            return createInBack(overshoot);
        case "out":
            return createOutBack(overshoot);
        case "inOut":
            return createInOutBack(overshoot);
    }
}
function makeElastic(variant, amplitude, period) {
    switch (variant) {
        case "in":
            return createInElastic(amplitude, period);
        case "out":
            return createOutElastic(amplitude, period);
        case "inOut":
            return createInOutElastic(amplitude, period);
    }
}
export function resolveEase(ease) {
    if (typeof ease === "function")
        return ease;
    if (typeof ease !== "string")
        return linear;
    const value = ease.trim();
    if (value.length === 0)
        return linear;
    const direct = directEases[value];
    if (Object.hasOwn(directEases, value) && direct)
        return direct;
    const factory = defaultFactories[value];
    if (Object.hasOwn(defaultFactories, value) && factory)
        return factory();
    const backMatch = BACK_PATTERN.exec(value);
    if (backMatch) {
        const variant = asVariant(backMatch[1]);
        if (!variant)
            return linear;
        const overshoot = parseOptionalNumber(backMatch[2]);
        if (overshoot === null)
            return linear;
        return makeBack(variant, overshoot);
    }
    const elasticMatch = ELASTIC_PATTERN.exec(value);
    if (elasticMatch) {
        const variant = asVariant(elasticMatch[1]);
        if (!variant)
            return linear;
        const amplitude = parseOptionalNumber(elasticMatch[2]);
        const period = parseOptionalNumber(elasticMatch[3]);
        if (amplitude === null || period === null)
            return linear;
        return makeElastic(variant, amplitude, period);
    }
    return linear;
}
