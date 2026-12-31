// Hub version tracks shared shell/deployment. Bump only the version of a game
// whose own code/rules/assets change; unrelated releases keep their game version.
export const HUB_VERSION='v8.1.1';
export const HUB_RELEASE_DATE='2026-12-31';
export const GAME_RELEASES=Object.freeze({
 '/':Object.freeze({version:'v8.1.1',updated:'2026-12-31'}),
 '/ludo':Object.freeze({version:'v1.0.0',updated:'2026-12-31'}),
 '/chess':Object.freeze({version:'v1.1.0',updated:'2026-12-31'}),
 '/xiangqi':Object.freeze({version:'v1.1.0',updated:'2026-12-31'}),
 '/moto':Object.freeze({version:'v0.1.1',updated:'2026-12-31'})
});
