import type { ITweenEventSource } from './ports.js';
export declare class TweenEvent<T> implements ITweenEventSource<T> {
    readonly replay: readonly T[];
    private readonly handlers;
    subscribe(handler: (event: T) => void): () => void;
    emit(event: T): void;
}
export declare function createTweenEvent<T>(): ITweenEventSource<T>;
