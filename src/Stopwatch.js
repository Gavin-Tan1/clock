export const StopwatchState = {
   STOPPED: 'Stopped',
   PAUSED: 'Paused',
   RUNNING: 'Running'
};

export class Stopwatch {
   constructor() {
      this.state = StopwatchState.STOPPED;
      this.lastUpdateTimestamp = 0;
      this.elapsedSeconds = 0;
   }

   isRunning() {
      return this.state == StopwatchState.RUNNING;
   }

   isPaused() {
      return this.state == StopwatchState.PAUSED;
   }

   isStopped() {
      return this.state == StopwatchState.STOPPED;
   }

   start() {
      this.state = StopwatchState.RUNNING;
      this.lastUpdateTimestamp = new Date().getTime();
      this.elapsedSeconds = 0;
   }

   pause() {
      if (this.state == StopwatchState.RUNNING) {
         this._updateElapsed();
         this.state = StopwatchState.PAUSED;
      }
   }

   resume() {
      if (this.state == StopwatchState.PAUSED) {
         this.lastUpdateTimestamp = new Date().getTime();
         this.state = StopwatchState.RUNNING;
      }
   }

   reset() {
      this.state = StopwatchState.STOPPED;
      this.lastUpdateTimestamp = 0;
      this.elapsedSeconds = 0;
   }

   update() {
      if (this.state == StopwatchState.RUNNING) {
         this._updateElapsed();
      }
   }

   _updateElapsed() {
      let timeElapsed = (new Date().getTime() - this.lastUpdateTimestamp) / 1000.0;
      this.elapsedSeconds += timeElapsed;
      this.lastUpdateTimestamp = new Date().getTime();
   }
}
