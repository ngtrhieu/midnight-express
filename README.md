# The Midnight Express

**[▶ Step aboard](https://ngtrhieu.github.io/midnight-express/)** (best on a computer with a dedicated graphics card; press `M` for sound)

![A seat by the window at night: a lit table lamp, a candle and red berries, and through the glass a frozen lake, a cabin and moonlit mountains under the northern lights](https://github.com/user-attachments/assets/5f64e9db-85e8-462f-83f4-a8652c70f467)

There is a dining car somewhere in the mountains. The lamps are lit, the tea is still hot, and the snow has not stopped all night. Sit by the window for as long as you like.

![The length of the carriage: green velvet seats, white tablecloths, brass racks and a midnight-blue ceiling painted with gold constellations](https://github.com/user-attachments/assets/88354b0d-0a97-4a30-b0eb-f2ed2485c589)

## Watch the film

No need to step aboard: press play. Turn the sound on for the gramophone.

**All aboard** (1:31): the length of the carriage, two tables laid for dinner, the painted ceiling and the gramophone. [Watch in 4K](https://ngtrhieu.github.io/midnight-express/recorded/aboard.mp4)

https://github.com/user-attachments/assets/bd8ac17f-e97d-4baa-8406-9ffd1b7c68ad

**By the window** (1:10): the frozen lake, the mountains and the northern lights. [Watch in 4K](https://ngtrhieu.github.io/midnight-express/recorded/window.mp4)

https://github.com/user-attachments/assets/2fe3a162-d180-4314-8619-b4de034cdf85

**On the tables** (1:19): what everybody left behind: a novel, a letter, a star chart, a game of chess, a toy train. [Watch in 4K](https://ngtrhieu.github.io/midnight-express/recorded/tables.mp4)

https://github.com/user-attachments/assets/03822b69-769f-45ae-9823-f7f2b3d63c4f

**By moonlight** (1:10): the lamps turned low, and the moon coming in. [Watch in 4K](https://ngtrhieu.github.io/midnight-express/recorded/moonlight.mp4)

https://github.com/user-attachments/assets/033e5b32-b78c-4a92-ba7b-b64e848ea6cd

## On board

Leave it alone and it plays as a film: slow shots of the tables, the aisle and the view, chosen to suit whatever the train is passing. Touch anything and the carriage is yours.

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Look around | drag | drag |
| Walk | `W` `A` `S` `D`, or click the carpet | tap the carpet |
| Sit down | click a seat, or `E` | tap a seat |
| Lean closer | scroll | pinch |
| Switch a lamp or candle: low, out, on | click it | tap it |
| Pick something up | click it, drag to turn it, click to put it back | the same, with a finger |
| Read the novel | click a page, swipe, or `←` `→` | tap a page or swipe |
| Look through the telescope | click it; drag to aim, scroll to look closer | tap it; drag, pinch |
| Play patience | click a card to move it, click the pack to turn one | tap |
| Dim every lamp | `L` | |
| Sound on or off | `M` | tap with two fingers |
| Back to the film | `Space` or `Esc` | double-tap |
| Next shot | `Space` during the film | |
| Full screen | `F` | |

Ten tables, and somebody has just left each of them. One seat is taken, by a bear. Try the watch, the letters, the snow globe, the chessboard, the toy train and the curtains.

Somebody left a game of patience half finished, and it can still be won. The rules are the usual ones, turning one card at a time, as often as you like. Click the bare mat twice for a new deal.

![An open book, a steaming cup of tea, a pocket watch, spectacles and macarons on a white tablecloth in lamplight](https://github.com/user-attachments/assets/03c4d5bd-c799-4370-b7a3-fded9ec1a72d)

The music comes from a gramophone at the front of the car. Walk up to it and it fills your ears; walk away and it thins out under the sound of the wheels. Click it to lift the needle.

![A brass flower-horn gramophone playing a record in a panelled corner, beside a small lit lamp](https://github.com/user-attachments/assets/7f96ac99-b846-4cee-941f-9206dbb234a8)

Dim the lamps when the moon is low on one side of the train. Its light comes through the windows, and the trees break it up as they go by.

![The same carriage with the lamps turned down and moonlight falling across the table and the seats](https://github.com/user-attachments/assets/e4bdc707-d933-44d4-89f9-cc70a4a297b3)

## How it is made

Everything you see was made in code for this project: no models, textures, photographs or scenes from anywhere else. [three.js](https://threejs.org) (MIT, in `vendor/`) handles WebGL; the shaders and the renderer around it are written here.

- **The light** inside is path traced ahead of time, by a small WebGPU tracer in `bake/`, and stored as one 24 MB file. It remembers how much light each nearby lamp gives to every spot, so any lamp or candle can be switched off by itself.
- **The moonlight** is live. It has soft shadows, and the real trees outside cut into it.
- **The journey** is a closed line about ten kilometres long, round a frozen lake, over three viaducts and past a village. The train really travels it, and on the bends you can see the engine ahead.
- **The ride** comes from the track. Each wheel strikes each rail joint, and now and then a rougher spot. The same blows nudge your view, rock the glasses, ring the tea, sway the flowers and make the clatter you hear.
- **The steam** is hundreds of separate motes. Once one has left the cup, only the air moves it, however hard the cup is shaken.
- **The curtains** are cloth hanging from a rail, tied back with a cord. They swing with the train, and so do the tassels.
- **The sound** is made in code too: wheels, wind, creaking wood, glasses, and a waltz written for this train, which leaves by the gramophone's horn and reaches each ear from there. The wheels ring hollow on the viaducts.
- **The windows** reflect the carriage behind you.
- **The picture** drops its resolution when a machine struggles, and raises it again when it can.

## Run it

There is no build step. With [Node](https://nodejs.org) installed:

```
npm start
```

Then open <http://localhost:4190>. If you change the carriage or its lamps, bake the light again with `npm run bake -- 1024` (about three minutes on a fast graphics card; it needs Chrome).

To record a reel of the film again, run `npm run film -- aboard` (or `window`, `tables`, `moonlight`). It takes two or three minutes and needs Chrome.

| Folder | What is in it |
| --- | --- |
| `src/carriage` | the carriage and everything in it |
| `src/world` | the line, land, trees, sky, weather and the rest of the train |
| `src/render` | materials, painted textures, reflections and the final picture |
| `src/camera` | the film, and you |
| `src/play` | what happens when you touch things |
| `src/sound` | the instruments, the waltz and the mix |
| `bake` | the light tracer |
| `tools` | the local server, the bake, test pictures and the film recorder |
| `recorded` | the film in 4K (AV1, about 310 MB in all) |
