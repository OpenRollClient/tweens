export { eases, resolveEase } from "./browser-eases.js";
export type EaseInput = string | ((t: number) => number);
export interface AnimationOptions {
    loop?: boolean;
    alternate?: boolean;
    duration?: number;
    delay?: number;
    ease?: EaseInput;
    autoplay?: boolean;
    onUpdate?: (self: JSAnimation) => void;
    onComplete?: (self: JSAnimation) => void;
    [key: string]: unknown;
}
export interface TimelineOptions {
    autoplay?: boolean;
    onUpdate?: (self: Timeline) => void;
    onComplete?: (self: Timeline) => void;
}
export interface JSAnimation {
    readonly duration: number;
    readonly currentTime: number;
    play(): this;
    pause(): this;
    restart(): this;
    seek(ms: number, mute?: boolean): this;
    cancel(): this;
    revert(): this;
}
export interface Timeline extends JSAnimation {
    add(target: object, options: AnimationOptions, position?: number | "<" | ">"): this;
}
export declare function animate(target: object, options: AnimationOptions): JSAnimation;
export declare function createTimeline(options?: TimelineOptions): Timeline;
type NumericKeys<T> = {
    [K in keyof T]-?: T[K] extends number ? K : never;
}[keyof T];
export type Animatable<T extends object> = {
    [K in NumericKeys<T>]: (value: number, duration?: number, ease?: EaseInput) => void;
} & {
    revert(): void;
};
interface PropertyTiming {
    duration?: number;
    ease?: EaseInput;
}
export interface AnimatableConfig extends PropertyTiming {
    [key: string]: number | EaseInput | PropertyTiming | undefined;
}
export declare function createAnimatable<T extends object>(target: T, config?: AnimatableConfig): Animatable<T>;
