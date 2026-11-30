import React, { useEffect, useRef } from 'react';
import classNames from 'classnames';

import css from './ExpandingTextarea.module.css';

const supportsFieldSizing = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');

// Delay before initial height sync so CSS (min/max-height) and value are applied.
const INITIAL_SYNC_DELAY_MS = 100;

/**
 * Textarea that grows/shrinks with its content.
 *
 * Prefers native CSS `field-sizing: content` when supported. Otherwise falls
 * back to JS height sync on input, controlled value changes, and ResizeObserver
 * (width/layout only). Avoids window resize listeners: on iOS Safari,
 * showing/hiding the browser chrome fires resize and height sync during scroll
 * interrupts momentum scrolling.
 *
 * @component
 * @param {Object} props textarea element props
 * @returns {JSX.Element}
 */
const ExpandingTextarea = props => {
  const { className, value, ...rest } = props;
  const textareaRef = useRef(null);

  // Last height applied by syncHeight function.
  const previousHeightRef = useRef(null);
  // Last observed width. This is used to ignore height-only ResizeObserver callbacks.
  const lastObservedWidthRef = useRef(null);
  // Guards against re-entrant syncHeight while updating style.height.
  // syncHeight writes style.height twice: first 'auto', then the measured height.
  const isSyncingRef = useRef(false);

  // Resize the textarea so its height matches its scrollHeight.
  const syncHeight = () => {
    const textareaElement = textareaRef.current;
    if (!textareaElement || isSyncingRef.current) {
      return;
    }

    isSyncingRef.current = true;
    try {
      // Temporarily clear height so scrollHeight reflects content size.
      textareaElement.style.height = 'auto';
      const nextHeight = `${textareaElement.scrollHeight}px`;
      previousHeightRef.current = nextHeight;
      textareaElement.style.height = nextHeight;
    } finally {
      isSyncingRef.current = false;
    }
  };

  useEffect(() => {
    // Is fallback behavior needed?
    if (supportsFieldSizing) {
      return undefined;
    }

    let resizeObserver = null;
    let handleInput = null;

    // Delay initial sync so CSS (min/max-height) and value are applied.
    const timeoutId = window.setTimeout(() => {
      const textareaElement = textareaRef.current;
      if (!textareaElement) {
        return;
      }

      handleInput = () => {
        syncHeight();
      };

      // Keep height in sync while typing - and sync once for any prefilled value.
      textareaElement.addEventListener('input', handleInput);
      syncHeight();

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(entries => {
          const width = entries[0]?.contentRect?.width;
          // Ignore height-only changes from our own style writes.
          // React to width/layout changes (e.g. breakpoint reflow).
          if (width === lastObservedWidthRef.current) {
            return;
          }
          lastObservedWidthRef.current = width;
          syncHeight();
        });
        resizeObserver.observe(textareaElement);
      }
    }, INITIAL_SYNC_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
      const textareaElement = textareaRef.current;
      if (textareaElement && handleInput) {
        textareaElement.removeEventListener('input', handleInput);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, []);

  // Sync height when the value changes on this controlled textarea.
  useEffect(() => {
    if (supportsFieldSizing) {
      return;
    }
    syncHeight();
  }, [value]);

  const valueMaybe = value !== undefined ? { value } : {};

  return (
    <textarea
      {...rest}
      {...valueMaybe}
      className={classNames(css.root, className)}
      ref={textareaRef}
    />
  );
};

export default ExpandingTextarea;
