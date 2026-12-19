// W4-WIRE: every "Invite someone" / "Add contact" way in (Home, the empty states, the compact window,
// the map) opens U4's Invite screen; the old Add contact sheet is no longer where they lead.
import { describe, expect, it } from 'vitest';
import { ADD_CONTACT_HREF } from '../contacts/add-contact-link.js';
import { PAGE_PARTS } from '../../lazy/pages.js';
import { REDIRECTS, goToEntries } from '../../nav.js';
import { ROUTES } from '../../router.js';
import { INVITE_HREF } from './home-screen.js';

describe('W4-WIRE: the ways to invite', () => {
  it("Home's Invite someone opens the Invite screen", () => {
    expect(INVITE_HREF).toBe('/contacts?invite');
  });

  it('the shared Add contact link opens the Invite screen too', () => {
    expect(ADD_CONTACT_HREF).toBe('/contacts?invite');
  });

  it('Go to (Cmd+K): Invite someone opens the Invite screen; New agent opens the Get started steps', () => {
    const entries = goToEntries(false);
    expect(entries.find((e) => e.label === 'Invite someone')?.path).toBe('/contacts?invite');
    expect(entries.find((e) => e.label === 'New ID')?.path).toBe('/start/app?add=agent');
  });
});

describe('Home: where it lives', () => {
  it('W4-SHELL-V2: /settings/home opens Home at /', () => {
    expect(REDIRECTS['/settings/home']).toBe('/');
    expect(ROUTES.some((r) => r.path === '/settings/home')).toBe(false);
    expect(PAGE_PARTS['/settings/home']).toBeUndefined();
  });
});
