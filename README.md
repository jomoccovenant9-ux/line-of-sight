# Line of Sight

A real-life shooting game for phones. Your phone is the gun and your camera is the map.

**Play:** https://jomoccovenant9-ux.github.io/line-of-sight/

Open it in Safari or Chrome and allow the camera. Tap **Host a match**, then **Invite friends** to send them the link. Nobody needs an account or an app.

## Modes

- **Practice:** shoot anyone in view for 60 seconds. They don't need a phone.
- **Drone attack:** solo waves with a boss every third.
- **Free for all:** 2 to 4 players in the same place.
- **Teams:** up to 3 against 3. Scan each player's top first, so wear different colours.
- **Drone race:** friends in different places, same drones, top score wins.

Play in a private place, never in public, and only with adults who know they're in the game.

## How it works

It is a plain website with no build step.

| File | What it does |
| --- | --- |
| `index.html` | Screens and styles |
| `js/main.js` | Match rules, guns, controls |
| `js/detect.js` | Finds people in the camera picture, on the phone |
| `js/world.js` | 3D guns and drones |
| `js/fx.js` | Lasers, sparks, smoke |
| `js/drones.js` | Drone waves and camera movement |
| `js/net.js` | Rooms and shared match state |
| `js/relay.js` | Carries messages between phones |
| `data/pose-model.json` | The person-finding model |

Video never leaves the phone. Names, scores, hits and the colours of players' tops pass through two free public MQTT relays (EMQX and HiveMQ), where others could read them, so use nicknames. The relays come with no guarantee. To use your own, set `self.SITE = { relays: ['wss://...'] }` in `index.html`.

## Credits

[three.js](https://threejs.org) (MIT), [TensorFlow.js](https://www.tensorflow.org/js) and its PoseNet model (Apache-2.0), [MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT).
