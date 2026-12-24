# The Midnight Express

**[▶ Step aboard](https://ngtrhieu.github.io/midnight-express/)** (best on a computer with a dedicated graphics card; press `M` for sound)

![A seat by the window at night: a lit table lamp, a candle and red berries, and through the glass a frozen lake, a cabin and moonlit mountains under the northern lights](docs/window.jpg)

There is a dining car somewhere in the mountains. The lamps are lit, the tea is still hot, and the snow has not stopped all night. Sit by the window for as long as you like.

![The length of the carriage: green velvet seats, white tablecloths, brass racks and a midnight-blue ceiling painted with gold constellations](docs/carriage.jpg)

## On board

Leave it alone and it plays as a film: slow shots of the tables, the aisle and the view, chosen to suit whatever the train is passing. Touch anything and the carriage is yours.

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Look around | drag | drag |
| Walk | `W` `A` `S` `D`, or click the carpet | tap the carpet |
| Sit down | click a seat, or `E` | tap a seat |
| Lean closer | scroll | pinch |
| Dim the lamps | `L` | |
| Sound on or off | `M` | tap with two fingers |
| Back to the film | `Space` or `Esc` | double-tap |
| Next shot | `Space` during the film | |
| Full screen | `F` | |

Ten tables, and somebody has just left each of them. One seat is taken, by a bear.

![An open book, a steaming cup of tea, a pocket watch, spectacles and macarons on a white tablecloth in lamplight](docs/table.jpg)

Dim the lamps when the moon is low on one side of the train. Its light comes through the windows, and the trees break it up as they go by.

![The same carriage with the lamps turned down and moonlight falling across the table and the seats](docs/moonlight.jpg)

## How it is made

Everything you see was made in code for this project: no models, textures, photographs or scenes from anywhere else. [three.js](https://threejs.org) (MIT, in `vendor/`) handles WebGL; the shaders and the renderer around it are written here.

- **The light** inside is path traced ahead of time, by a small WebGPU tracer in `bake/`, and stored as one 16 MB file. Lamps, candles and sky are separate layers, so the candles can flicker and the lamps can dim.
- **The moonlight** is live. It has soft shadows, and the real trees outside cut into it.
- **The journey** is a closed line about ten kilometres long, round a frozen lake, over three viaducts and past a village. The train really travels it, and on the bends you can see the engine ahead.
- **The ride** comes from the track. Each wheel strikes each rail joint, and now and then a rougher spot. The same blows nudge your view, rock the glasses, ring the tea, sway the flowers and make the clatter you hear.
- **The sound** is made in code too: wheels, wind, creaking wood, glasses, and a waltz written for this train, on a gramophone past the far door. The wheels ring hollow on the viaducts.
- **The windows** reflect the carriage behind you.
- **The picture** drops its resolution when a machine struggles, and raises it again when it can.

## Run it

There is no build step. With [Node](https://nodejs.org) installed:

```
npm start
```

Then open <http://localhost:4190>. If you change the carriage or its lamps, bake the light again with `npm run bake -- 1024` (about two minutes on a fast graphics card; it needs Chrome).

| Folder | What is in it |
| --- | --- |
| `src/carriage` | the carriage and everything in it |
| `src/world` | the line, land, trees, sky, weather and the rest of the train |
| `src/render` | materials, painted textures, reflections and the final picture |
| `src/camera` | the film, and you |
| `src/sound` | the instruments, the waltz and the mix |
| `bake` | the light tracer |
| `tools` | the local server, the bake and test pictures |
