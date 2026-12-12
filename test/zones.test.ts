import { describe, expect, it } from 'vitest';
import { findRoomUdn } from '../src/main/raumfeld/zones';

const room = `<room name='One Room' udn='uuid:room-1'><renderer udn='uuid:rend-1' name='Speaker One Room'></renderer></room>`;

describe('findRoomUdn', () => {
  it('finds a room that is in a zone', () => {
    const x = `<zoneConfig><zones><zone udn='uuid:z'>${room}</zone></zones></zoneConfig>`;
    expect(findRoomUdn(x, 'rend-1')).toBe('room-1');
  });
  it('finds an unassigned room (no zone, e.g. after Bluetooth)', () => {
    const x = `<zoneConfig><zones></zones><unassignedRooms>${room}</unassignedRooms></zoneConfig>`;
    expect(findRoomUdn(x, 'rend-1')).toBe('room-1');
  });
  it('returns undefined for an unknown renderer', () => {
    expect(findRoomUdn(`<zoneConfig><zones/></zoneConfig>`, 'rend-1')).toBeUndefined();
  });
});
