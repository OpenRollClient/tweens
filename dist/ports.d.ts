export declare const ETweenTimeDomain: {
    readonly Scaled: 0;
    readonly Unscaled: 1;
    readonly Driven: 2;
};
export type TTweenTimeDomain = (typeof ETweenTimeDomain)[keyof typeof ETweenTimeDomain];
export interface ITweenVector3<T> {
    x: T;
    y: T;
    z: T;
}
export interface ITweenRngSnapshot {
    name: string;
    s0: number;
    s1: number;
    s2: number;
    s3: number;
    count: number;
}
export interface ITweenRngStream {
    readonly name: string;
    readonly count: number;
    next(): number;
    int(min: number, max: number): number;
    float(min: number, max: number): number;
    chance(percent: number): number;
    pick<T>(items: readonly T[]): T;
    weighted(weights: readonly number[]): number;
    shuffle<T>(items: readonly T[]): T[];
    gaussian(): number;
    derive(label: string): ITweenRngStream;
    snapshot(): ITweenRngSnapshot;
    restore(snapshot: ITweenRngSnapshot): void;
    reseed(seed: number): void;
}
export interface ITweenRngNoise {
    value1(x: number): number;
    value2(x: number, y: number): number;
}
export interface ITweenEvent<T> {
    subscribe(handler: (event: T) => void): () => void;
    readonly replay: readonly T[];
}
export interface ITweenEventSource<T> extends ITweenEvent<T> {
    emit(event: T): void;
}
export type TTweenEventFactory = <T>() => ITweenEventSource<T>;
export interface ITweenEnginePorts {
    now(): number;
    delta(domain: TTweenTimeDomain): number;
    root(): ITweenRngStream;
    noise(): ITweenRngNoise;
}
