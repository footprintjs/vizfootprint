import React, { useLayoutEffect, useRef } from 'react';
import { StorySlides } from 'vizfootprint-ui/story/page';

export function Pages({ turns, index, select, mode, actions, render }) {
  const flow = useRef();
  useLayoutEffect(() => {
    const node = flow.current;
    if (!node || !turns.length) return;
    const anchor = node.children[index];
    if (anchor) node.scrollTop += anchor.getBoundingClientRect().top - node.getBoundingClientRect().top;
  }, [mode]);
  if (mode === 'slides' || !turns.length) return <StorySlides
    steps={turns} index={index} onIndexChange={select} renderStep={render} actions={actions}
    empty={<p>Choose <strong>Save to story</strong> under an answer in the chart guide.</p>}/>;
  return <>
    <div className="story-page story-flow" ref={flow} tabIndex={0} aria-label="Reading view"
      onScroll={event => {
        const box = event.currentTarget;
        const top = box.getBoundingClientRect().top + box.clientHeight * .35;
        const current = [...box.children].findIndex(el => el.getBoundingClientRect().bottom > top);
        if (current >= 0) select(current);
      }}>
      {turns.map((item, i) => <section key={item.id}><div className="step-no">Finding {i + 1}</div>{render(item)}</section>)}
    </div>
    <div className="story-tools"><span>Finding {index + 1} of {turns.length}</span>{actions}</div>
  </>;
}
