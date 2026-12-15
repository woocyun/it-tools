/**
 * bcryptjs, loaded so that its slices of work give the screen a turn in between.
 *
 * bcryptjs splits a hash into slices of about 100 ms and schedules each with the first of
 * `setImmediate`, `scheduler.postTask` and `setTimeout` that exists, which it picks when its
 * module runs. In React Native, `setImmediate` callbacks all run before control goes back to
 * the native side, so a chain of them blocks the screen until the hash is done. `setTimeout`
 * goes through a native timer and lets a frame be drawn between slices, so the other two are
 * hidden while the module runs and put back straight away.
 *
 * Imports run in the order written, so `hide-immediate` must stay first. Nothing else in the
 * app imports bcryptjs, so this is where its module runs. (The ES module build is the one to
 * use: its package marks Node's `crypto` as absent in a browser build, which the CommonJS
 * build's folder does not.) A test checks that slices go through `setTimeout`.
 */
import { restoreImmediate } from './hide-immediate';
import * as bcryptjs from 'bcryptjs';

restoreImmediate();

export { bcryptjs };
