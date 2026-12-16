export class TweenEvent {
    replay = [];
    handlers = new Set();
    subscribe(handler) {
        this.handlers.add(handler);
        return () => {
            this.handlers.delete(handler);
        };
    }
    emit(event) {
        for (const handler of [...this.handlers]) {
            try {
                handler(event);
            }
            catch {
                // An observer must not interrupt playback or suppress other observers.
            }
        }
    }
}
export function createTweenEvent() {
    return new TweenEvent();
}
