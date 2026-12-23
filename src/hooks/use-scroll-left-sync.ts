import { useEffectEvent, useLayoutEffect, useRef } from "react";

/**
 * Keeps two boxes scrolled equally far sideways, such as a table and a header outside it. The leader is the one the
 * reader scrolls. The follower only scrolls by itself when the browser shows a control in it that gets focus, and then
 * the leader follows. Both get `data-scrolled` while scrolled away from the left edge, and `data-more` while there is
 * more to the right, for styles that only apply then.
 */
export function useScrollLeftSync<Leader extends HTMLElement, Follower extends HTMLElement>() {
  const leaderRef = useRef<Leader>(null);
  const followerRef = useRef<Follower>(null);
  const written = useRef(0);

  const onLeaderScroll = () => {
    const leader = leaderRef.current;
    const follower = followerRef.current;
    if (!leader || !follower) return;
    follower.scrollLeft = leader.scrollLeft;
    written.current = follower.scrollLeft;
    const hasMore = Math.ceil(leader.scrollLeft + leader.clientWidth) < leader.scrollWidth;
    for (const box of [leader, follower]) {
      box.toggleAttribute("data-scrolled", leader.scrollLeft > 0);
      box.toggleAttribute("data-more", hasMore);
    }
  };
  const onFollowerScroll = () => {
    const leader = leaderRef.current;
    const follower = followerRef.current;
    // The scroll that follows the leader fires this too, after the leader may have moved on.
    if (!leader || !follower || follower.scrollLeft === written.current) return;
    leader.scrollLeft = follower.scrollLeft;
  };

  const onResize = useEffectEvent(onLeaderScroll);
  useLayoutEffect(() => {
    const leader = leaderRef.current;
    if (!leader) return;
    const observer = new ResizeObserver(() => onResize());
    for (const box of [leader, ...leader.children]) observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return { leaderRef, followerRef, onLeaderScroll, onFollowerScroll };
}
