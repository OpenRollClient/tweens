import { resolveEase } from "./browser-eases.js";
export { eases, resolveEase } from "./browser-eases.js";
const G = globalThis;
const activeTickers = new Set();
let frameId;
function scheduleFrame() {
    if (frameId !== undefined || activeTickers.size === 0 || typeof G.requestAnimationFrame !== "function")
        return;
    frameId = G.requestAnimationFrame(frame);
}
function frame(now) {
    frameId = undefined;
    for (const ticker of Array.from(activeTickers))
        ticker.tick(now);
    if (activeTickers.size > 0)
        scheduleFrame();
}
function subscribe(ticker) {
    if (typeof G.requestAnimationFrame !== "function")
        return;
    activeTickers.add(ticker);
    scheduleFrame();
}
function unsubscribe(ticker) {
    activeTickers.delete(ticker);
    if (activeTickers.size === 0 && frameId !== undefined && typeof G.cancelAnimationFrame === "function") {
        G.cancelAnimationFrame(frameId);
        frameId = undefined;
    }
}
const RESERVED = new Set(["duration", "delay", "ease", "autoplay", "onUpdate", "onComplete", "loop", "alternate"]);
function numberValue(v, name) {
    if (typeof v !== "number" || !Number.isFinite(v))
        throw new TypeError(`Expected numeric value for "${name}"`);
    return v;
}
function collect(target, options, fromAt) {
    const tracks = [];
    const rec = target;
    for (const key of Object.keys(options)) {
        if (RESERVED.has(key))
            continue;
        const v = options[key];
        if (Array.isArray(v)) {
            if (v.length !== 2)
                throw new TypeError(`Expected [from, to] for "${key}"`);
            tracks.push({ key, from: numberValue(v[0], key), to: numberValue(v[1], key) });
        }
        else if (typeof v === "number") {
            tracks.push({ key, from: fromAt ? fromAt(key) : numberValue(rec[key], key), to: numberValue(v, key) });
        }
        else if (v !== undefined)
            throw new TypeError(`Expected numeric or [from, to] for "${key}"`);
    }
    return tracks;
}
class Animation {
    _alternate;
    target;
    tracks;
    _dur;
    _delay;
    _total;
    _ease;
    _manual;
    _onUpdate;
    _onComplete;
    _original;
    _time = 0;
    _playing = false;
    _start = null;
    _completed = false;
    _cancelled = false;
    constructor(target, options, manual = false, tracks) {
        this.target = target;
        const rec = target;
        this.tracks = tracks ?? collect(target, options);
        this._original = this.tracks.map((tr) => ({
            key: tr.key,
            existed: Object.prototype.hasOwnProperty.call(target, tr.key),
            value: rec[tr.key],
        }));
        this._dur = Math.max(0, options.duration ?? 1000);
        this._delay = Math.max(0, options.delay ?? 0);
        this._alternate = options.alternate === true;
        this._total = options.loop && this._dur > 0 && !manual ? Infinity : this._dur + this._delay;
        this._ease = resolveEase(options.ease);
        this._manual = manual;
        this._onUpdate = options.onUpdate;
        this._onComplete = options.onComplete;
        if (!manual && options.autoplay !== false)
            this.play();
    }
    get duration() {
        return this._total;
    }
    get currentTime() {
        return this._time;
    }
    _progress(t) {
        if (this._total === Infinity) {
            const cycle = Math.max(0, t - this._delay) / this._dur;
            const phase = cycle % 1;
            return this._ease(this._alternate && Math.floor(cycle) % 2 ? 1 - phase : phase);
        }
        const p = this._dur <= 0 ? (t >= this._delay ? 1 : 0) : Math.min(1, Math.max(0, (t - this._delay) / this._dur));
        return this._ease(p);
    }
    _apply(t) {
        const e = this._progress(t), rec = this.target;
        for (const tr of this.tracks)
            rec[tr.key] = tr.from + (tr.to - tr.from) * e;
    }
    _valueAt(key, t) {
        const tr = this.tracks.find((x) => x.key === key);
        if (!tr)
            return undefined;
        const e = this._progress(t);
        return tr.from + (tr.to - tr.from) * e;
    }
    _render(t, emit) {
        t = Math.min(this._total, Math.max(0, t));
        const wasDone = this._completed, done = t >= this._total;
        this._time = t;
        this._apply(t);
        if (!done)
            this._completed = false;
        if (emit && this._onUpdate && !(wasDone && done))
            this._onUpdate(this);
        if (done && !wasDone && !this._cancelled) {
            this._completed = true;
            if (!this._manual) {
                this._playing = false;
                unsubscribe(this);
            }
            if (emit && this._onComplete)
                this._onComplete(this);
        }
    }
    _beforeStart() {
        this._time = 0;
        this._completed = false;
    }
    tick(now) {
        if (!this._playing)
            return;
        if (this._start === null)
            this._start = now - this._time;
        this._render(Math.max(0, now - this._start), true);
    }
    play() {
        if (this._playing)
            return this;
        if (this._completed || this._time >= this._total) {
            this._time = 0;
            this._completed = false;
        }
        this._cancelled = false;
        this._apply(this._time);
        this._playing = true;
        // A pointer can retarget every frame. Start at the input event so the
        // first paint already advances toward that target.
        this._start = G.performance ? G.performance.now() - this._time : null;
        subscribe(this);
        return this;
    }
    pause() {
        if (this._playing) {
            this._playing = false;
            unsubscribe(this);
        }
        return this;
    }
    restart() {
        if (this._playing) {
            this._playing = false;
            unsubscribe(this);
        }
        this._time = 0;
        this._completed = false;
        this._cancelled = false;
        this._start = null;
        return this.play();
    }
    seek(ms, mute = false) {
        this._start = null;
        this._render(ms, !mute);
        return this;
    }
    cancel() {
        this._playing = false;
        this._cancelled = true;
        this._start = null;
        unsubscribe(this);
        return this;
    }
    revert() {
        this.cancel();
        const rec = this.target;
        for (const o of this._original) {
            if (o.existed)
                rec[o.key] = o.value;
            else
                delete rec[o.key];
        }
        this._time = 0;
        this._completed = false;
        this._cancelled = false;
        return this;
    }
}
class TimelineImpl {
    _children = [];
    _baseline = new Map();
    _onUpdate;
    _onComplete;
    _duration = 0;
    _time = 0;
    _playing = false;
    _start = null;
    _completed = false;
    _cancelled = false;
    constructor(options) {
        this._onUpdate = options.onUpdate;
        this._onComplete = options.onComplete;
    }
    get duration() {
        return this._duration;
    }
    get currentTime() {
        return this._time;
    }
    _base(target, key) {
        const props = this._baseline.get(target), value = props && props.has(key) ? props.get(key) : target[key];
        return numberValue(value, key);
    }
    _valueAt(target, key, t) {
        let found = false, value = 0;
        for (const c of this._children) {
            if (c.target !== target || c.start > t)
                continue;
            const v = c.anim._valueAt(key, Math.min(c.anim.duration, Math.max(0, t - c.start)));
            if (v !== undefined) {
                found = true;
                value = v;
            }
        }
        return found ? value : this._base(target, key);
    }
    add(target, options, position) {
        const dur = Math.max(0, options.duration ?? 1000), delay = Math.max(0, options.delay ?? 0);
        const total = dur + delay, prev = this._children[this._children.length - 1];
        let start = this._duration;
        if (position === "<")
            start = prev ? prev.start : 0;
        else if (position === ">")
            start = prev ? prev.end : 0;
        else if (typeof position === "number" && Number.isFinite(position))
            start = Math.max(0, position);
        const tracks = collect(target, options, (key) => this._valueAt(target, key, start));
        let base = this._baseline.get(target);
        if (!base) {
            base = new Map();
            this._baseline.set(target, base);
        }
        for (const tr of tracks)
            if (!base.has(tr.key))
                base.set(tr.key, target[tr.key]);
        const anim = new Animation(target, options, true, tracks);
        this._children.push({ anim, start, end: start + total, target });
        if (start + total > this._duration)
            this._duration = start + total;
        return this;
    }
    _resetBaseline() {
        for (const [target, props] of this._baseline) {
            const rec = target;
            for (const [key, value] of props)
                rec[key] = value;
        }
    }
    _apply(t, emit) {
        t = Math.min(this._duration, Math.max(0, t));
        this._time = t;
        this._resetBaseline();
        for (const c of this._children) {
            const local = t - c.start;
            if (local < 0)
                c.anim._beforeStart();
            else
                c.anim._render(Math.min(local, c.anim.duration), emit);
        }
    }
    _render(t, emit) {
        t = Math.min(this._duration, Math.max(0, t));
        const wasDone = this._completed, done = t >= this._duration;
        this._apply(t, emit);
        if (!done)
            this._completed = false;
        if (emit && this._onUpdate && !(wasDone && done))
            this._onUpdate(this);
        if (done && !wasDone && !this._cancelled) {
            this._completed = true;
            this._playing = false;
            unsubscribe(this);
            if (emit && this._onComplete)
                this._onComplete(this);
        }
    }
    tick(now) {
        if (!this._playing)
            return;
        if (this._start === null)
            this._start = now - this._time;
        this._render(Math.max(0, now - this._start), true);
    }
    play() {
        if (this._playing)
            return this;
        if (this._completed || this._time >= this._duration) {
            this._time = 0;
            this._completed = false;
        }
        this._cancelled = false;
        this._apply(this._time, false);
        this._playing = true;
        this._start = null;
        subscribe(this);
        return this;
    }
    pause() {
        if (this._playing) {
            this._playing = false;
            unsubscribe(this);
        }
        return this;
    }
    restart() {
        if (this._playing) {
            this._playing = false;
            unsubscribe(this);
        }
        this._time = 0;
        this._completed = false;
        this._cancelled = false;
        this._start = null;
        return this.play();
    }
    seek(ms, mute = false) {
        this._start = null;
        this._render(ms, !mute);
        return this;
    }
    cancel() {
        this._playing = false;
        this._cancelled = true;
        this._start = null;
        unsubscribe(this);
        return this;
    }
    revert() {
        this.cancel();
        this._resetBaseline();
        this._time = 0;
        this._completed = false;
        this._cancelled = false;
        return this;
    }
}
export function animate(target, options) {
    return new Animation(target, options);
}
export function createTimeline(options = {}) {
    const timeline = new TimelineImpl(options);
    if (options.autoplay !== false)
        timeline.play();
    return timeline;
}
export function createAnimatable(target, config = {}) {
    const record = target;
    const cfg = config;
    const defaultDuration = typeof config.duration === "number" ? config.duration : 300;
    const defaultEaseInput = config.ease;
    const tracks = [];
    const keys = Object.keys(target);
    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (key === undefined)
            continue;
        const initial = record[key];
        if (typeof initial !== "number")
            continue;
        let duration = defaultDuration;
        let easeInput = defaultEaseInput;
        const raw = cfg[key];
        if (typeof raw === "number") {
            duration = raw;
        }
        else if (typeof raw === "string" || typeof raw === "function") {
            easeInput = raw;
        }
        else if (raw !== null && typeof raw === "object") {
            const channel = raw;
            if (typeof channel.duration === "number")
                duration = channel.duration;
            if (channel.ease !== undefined)
                easeInput = channel.ease;
        }
        const track = {
            key,
            initial,
            from: initial,
            to: initial,
            start: 0,
            duration,
            ease: resolveEase(easeInput),
            activeIndex: -1,
        };
        tracks.push(track);
    }
    const active = new Array(tracks.length);
    let activeCount = 0;
    let subscribed = false;
    function removeActive(track) {
        const index = track.activeIndex;
        if (index < 0)
            return;
        const lastIndex = activeCount - 1;
        activeCount = lastIndex;
        const last = active[lastIndex];
        active[lastIndex] = undefined;
        if (index !== lastIndex && last !== undefined) {
            active[index] = last;
            last.activeIndex = index;
        }
        track.activeIndex = -1;
        if (activeCount === 0 && subscribed) {
            unsubscribe(ticker);
            subscribed = false;
        }
    }
    function valueAt(track, now) {
        if (track.activeIndex < 0) {
            const current = record[track.key];
            return typeof current === "number" ? current : track.to;
        }
        const elapsed = now - track.start;
        const duration = track.duration;
        if (duration <= 0)
            return track.to;
        if (elapsed <= 0)
            return track.from;
        if (elapsed >= duration)
            return track.to;
        return track.from + (track.to - track.from) * track.ease(elapsed / duration);
    }
    const ticker = {
        tick(now) {
            for (let i = activeCount - 1; i >= 0; i--) {
                const track = active[i];
                if (track === undefined)
                    continue;
                const elapsed = now - track.start;
                const duration = track.duration;
                let complete = false;
                let value;
                if (duration <= 0) {
                    value = track.to;
                    complete = true;
                }
                else if (elapsed <= 0) {
                    value = track.from;
                }
                else if (elapsed >= duration) {
                    value = track.to;
                    complete = true;
                }
                else {
                    value = track.from + (track.to - track.from) * track.ease(elapsed / duration);
                }
                record[track.key] = value;
                if (complete)
                    removeActive(track);
            }
        },
    };
    const api = {};
    for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        if (track === undefined)
            continue;
        const key = track.key;
        api[key] = (value, duration, ease) => {
            const now = G.performance?.now() ?? 0;
            const current = valueAt(track, now);
            if (duration !== undefined)
                track.duration = duration;
            if (ease !== undefined)
                track.ease = resolveEase(ease);
            track.from = current;
            track.to = value;
            track.start = now;
            if (track.duration <= 0 || current === value) {
                record[key] = value;
                if (track.activeIndex >= 0)
                    removeActive(track);
                return api;
            }
            if (!subscribed) {
                subscribe(ticker);
                subscribed = true;
            }
            if (track.activeIndex < 0) {
                track.activeIndex = activeCount;
                active[activeCount] = track;
                activeCount++;
            }
            return api;
        };
    }
    api.revert = () => {
        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i];
            if (track === undefined)
                continue;
            track.activeIndex = -1;
            track.from = track.initial;
            track.to = track.initial;
            track.start = 0;
            record[track.key] = track.initial;
        }
        for (let i = 0; i < active.length; i++) {
            active[i] = undefined;
        }
        activeCount = 0;
        if (subscribed) {
            unsubscribe(ticker);
            subscribed = false;
        }
    };
    return api;
}
