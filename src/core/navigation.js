// core/navigation.js — one back control for every screen. A screen opened
// from a deep link has no router history to pop, so it must land somewhere
// instead of doing nothing: the player screens hide the tabs, and a back
// arrow that never leaves is a dead end.
import { canGoBack, goBack, goTo } from 'flet-box';

export const leaveScreen = () => {
  if (canGoBack()) goBack();
  else goTo('/');
};
