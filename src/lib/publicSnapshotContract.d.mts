import type { PublicEvent, PublicSiteSnapshot } from '../types';
export function assertPublicEvent(event: unknown, winnersOnly?: boolean): asserts event is PublicEvent;
export function assertPublicSnapshot(data: unknown): asserts data is PublicSiteSnapshot;
