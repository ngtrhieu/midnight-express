// Makes the sounds away from the picture, most needed first.
import { weather, clack, clink, creak, room, waltz, click, puff, match, tick, toot, chuff, paper, wood, cloth, lift } from './synth.js';
const R = 44100, some = (n, f) => Array.from({ length: n }, (_, i) => f(i)), send = (name, rate, takes) => postMessage({ name, rate, takes }, takes.flat().map((a) => a.buffer));
send('rumble', 22050, [some(2, (i) => weather(22050, 11, 11 + i, 2))]);
send('wind', R, [some(2, (i) => weather(R, 7, 21 + i, 1))]);
send('clack', R, some(6, (i) => [clack(R, 31 + i)]));
const own = Number(self.name) || R; send('room', own, [some(2, (i) => room(own, 41 + i))]); // an echo has to be made at the device's own rate
send('creak', R, some(6, (i) => [creak(R, 51 + i)]));
send('glass', R, some(7, (i) => [clink(R, 61 + i)]));
send('china', R, some(4, (i) => [clink(R, 71 + i, true)]));
for (const [name, f, n] of [['click', click, 3], ['puff', puff, 3], ['match', match, 2], ['tick', tick, 2], ['toot', toot, 1], ['chuff', chuff, 4], ['paper', paper, 3], ['wood', wood, 4], ['cloth', cloth, 3], ['lift', lift, 3]]) send(name, R, some(n, (i) => [f(R, 81 + i)]));
const w = waltz(); send('waltz', w.rate, [[w.data]]);
close();
