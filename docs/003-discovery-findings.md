# Discovery & control findings (Teufel One M, fw protocolVersion 12345)

Observed on the real device; fixtures live in `test/fixtures/`.

- One speaker announces **three root devices + a setup device**, each on its own **ephemeral port**
  (always follow SSDP `LOCATION`; never hardcode ports): MediaRenderer ("Speaker One Room"),
  ConfigDevice, MediaServer ("Raumfeld MediaServer"), RaumfeldDevice (setup – ignored).
- Manufacturer is **"Lautsprecher Teufel GmbH"**. Identification = Teufel/Raumfeld marker in the _fetched description_
  (`raumfeld:` elements, `schemas-raumfeld-com` type, or manufacturer
  /teufel|raumfeld/i). A MediaServer/Renderer type alone is never enough (FRITZ!Box is one too).
- Announcements are duplicated and one was malformed (`Location: 192.168.178.32`, no scheme) → dropped.
  Descriptions are fetched once per distinct LOCATION; negatives are cached.
- Serial numbers do not unify devices; group by host IP.
- `ConnectionManager` SCPD is `cm.xml` (no leading slash) → resolve against the description URL.
- **ConfigService has no zone actions** (only GetPublicKey / Get/SetPreferences / GetRevision /
  GetDevice; the preferences are encrypted, format not reverse-engineered). Zones are managed through the host's
  plain HTTP service instead, see "Host HTTP service" below. (Earlier notes claimed `:47365` was not served: wrong.)
- **Volume/mute/transport state**: plain `RenderingControl` / `AVTransport` on the room renderer work (`GetVolume` → 35,
  `GetTransportInfo` ok).
- **Favorites** live in `0/Favorites/{MyFavorites,RecentlyPlayed,MostPlayed,...}` of the MediaServer.
  `BrowseDirectChildren` items have **no `<res>`**, only `raumfeld:ebrowse`; `BrowseMetadata` on the
  item returns a `<res protocolInfo="http-get:*:audio/x-mpegurl:*">` TuneIn playlist URL.

## Playing a favorite (solved)

Favorites cannot be played on the bare room renderer (`Speaker One Room`, `/AVTransport/ctrl`): it
has no queue and no TuneIn decoder (errors: GStreamer plug-in missing / "not enough data" / 701).
The official app and the hardware buttons play through the **zone's virtual renderer**
(`modelDescription` "Virtual Media Player", control URL `/TransportService/Control`, listed under the
MediaServer's `0/Zones`). It appeared once the speaker had been started with its own button.

On that renderer, send the object reference (not a stream URL):

```
SetAVTransportURI  CurrentURI = dlna-playsingle://uuid%3A<mediaserver-udn>
                                 ?sid=urn%3Aupnp-org%3AserviceId%3AContentDirectory
                                 &iid=<url-encoded object id, e.g. 0%2FFavorites%2FMyFavorites%2F10>
                   CurrentURIMetaData = ""            (the item's DIDL also works)
Play               Speed = 1
```

Verified on hardware: `TRANSITIONING` -> `PLAYING`, track title from `GetPositionInfo.TrackMetaData`.
Note the `uuid%3A` (encoded colon) – plain `uuid:` is not what the device itself uses. The device
rewrites `GetMediaInfo` to `dlna-playcontainer://…&cid=0%2FZones%2Fuuid%253A<zone>&md=0&fii=0` (the zone
queue "Track List"); its `GetPositionInfo.TrackMetaData` holds the real item. Favorite ids are
`0/Favorites/MyFavorites/<n>` (the title is not part of the id). Container favorites use the
`dlna-playcontainer://…&cid=<id>&md=0` form (implemented, not yet verified on hardware).

### Host HTTP service (port 47365) - creates zones

The host serves a plain HTTP API on **fixed port 47365** (same host IP as the speaker):

- `GET /<any-uuid>/getZones` - long-poll; the first chunk is the `<zoneConfig>` XML. Rooms are under
  `<zones><zone>` or, when not in a zone, `<unassignedRooms>`. A room whose renderer has a Bluetooth
  client shows `bluetooth='active'`.
- `GET /connectRoomToZone?roomUDN=uuid:<room>&zoneUDN=` - empty `zoneUDN` creates a new zone for the room.
  (`/dropRoomJob?roomUDN=...` removes a room from its zone.)

This is what the official app does when you start a favorite during Bluetooth (observed through
event subscriptions: `ConfigService` ZoneConfig revision -> new zone renderer within ~1 s -> favorite
played via `dlna-playsingle` on the zone). Verified on hardware.

### No zone (Bluetooth client connected)

While a Bluetooth client is connected the speaker has **no zone renderer**: it is not announced, the
old port is dead, and `0/Zones` keeps listing a stale queue. The room renderer then cannot resolve
`dlna-play*` URIs (`Play` -> 701, status "Stream doesn't contain enough data"), and `Stop` /
`LeaveStandby` do not bring the zone back. No UPnP action creates a zone (ConfigService, SetupService
and RaumfeldGenerator have none). A hardware preset button press does: a **new** zone renderer (new
UDN and port each time) appears within a second, receives the same `dlna-playsingle://…iid=<favorite>`
URI, and the room starts playing - the zone is created by the speaker/host itself, not by a client.

**The app now creates the zone first** (`createZoneForRenderer` in `src/main/raumfeld/zones.ts`, called from
`Controller.playFavorite`) and plays through it. This matters: a favorite played directly on the room
renderer works, but the hardware play/pause button does nothing, because the button is only published as
an event (`RaumfeldGenerator` `TransportControlButtons`: `Button[play-pause]=shortpress`) and only a
zone reacts to it. With the zone, the hardware button stops playback.

Fallback if zone creation fails or the zone does not appear within ~6 s (`resolveDirectStream`): `BrowseMetadata` the favorite, GET its TuneIn
`res` URL (`Tune.ashx`, answers with the plain stream URL, e.g. `https://streamer.radio.co/…/listen`),
and send that as `SetAVTransportURI` (+ item DIDL) and `Play` to the **room renderer**. Needs internet
on the PC; works for radio items only (containers still need a zone).
