import http from 'node:http';
import { asArray, xml } from '../upnp/xml';

/** The Raumfeld host's own HTTP service (the one the official app and PyRaumfeld use). */
const HOST_PORT = 47365;

/** Read the first document of the host's `getZones` long-poll (it then keeps the socket open). */
function getZonesXml(host: string, timeoutMs = 4000): Promise<string> {
  return new Promise((resolve, reject) => {
    const session = crypto.randomUUID();
    const req = http.get({ host, port: HOST_PORT, path: `/${session}/getZones` }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => {
        body += c;
        if (body.includes('</zoneConfig>')) {
          req.destroy();
          resolve(body);
        }
      });
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('getZones timed out')));
    req.on('error', reject);
  });
}

/** UDN (without `uuid:`) of the room that owns the given room-renderer UDN, if the host lists it. */
export function findRoomUdn(zoneConfigXml: string, rendererUdn: string): string | undefined {
  const doc: any = xml.parse(zoneConfigXml);
  const cfg = doc?.zoneConfig ?? {};
  const rooms = [
    ...asArray<any>(cfg.zones?.zone).flatMap((z) => asArray<any>(z.room)),
    ...asArray<any>(cfg.unassignedRooms?.room),
  ];
  const strip = (u: unknown) => String(u ?? '').replace(/^uuid:/, '');
  for (const r of rooms) {
    if (asArray<any>(r.renderer).some((x) => strip(x['@_udn']) === rendererUdn)) {
      return strip(r['@_udn']);
    }
  }
  return undefined;
}

/**
 * Ask the host to put the room into a new zone, like the official app does when it starts
 * playback while no zone exists (e.g. after Bluetooth). Resolves once the host accepted it;
 * the zone's virtual renderer shows up via SSDP shortly afterwards.
 */
export async function createZoneForRenderer(host: string, rendererUdn: string): Promise<void> {
  const room = findRoomUdn(await getZonesXml(host), rendererUdn);
  if (!room) throw new Error('The host does not list this speaker as a room');
  const url = `http://${host}:${HOST_PORT}/connectRoomToZone?roomUDN=${encodeURIComponent(`uuid:${room}`)}&zoneUDN=`;
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`Creating a zone failed: HTTP ${r.status}`);
}
