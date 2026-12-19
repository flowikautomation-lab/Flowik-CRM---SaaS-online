"use client";

import React, { useRef } from "react";
import { AnimatePresence, m, useInView } from "framer-motion";
import { MOTION_VARIANTS, clampStaggerIndex } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export interface ListRevealProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  className?: string;
  itemClassName?: string;
  as?: "ul" | "div";
}

export function ListReveal<T>({
  items,
  getKey,
  renderItem,
  className = "space-y-2",
  itemClassName = "",
  as = "ul",
}: ListRevealProps<T>) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.1 });
  const { shouldReduceMotion } = useMotionPreferences();

  const content = (
    <AnimatePresence initial={false}>
      {items.map((item, index) => {
        const key = getKey(item, index);
        const custom = {
          index: clampStaggerIndex(index),
          reduced: shouldReduceMotion,
        };

        if (as === "ul") {
          return (
            <m.li
              key={key}
              layout={!shouldReduceMotion}
              custom={custom}
              variants={MOTION_VARIANTS.listItem}
              initial="hidden"
              animate={inView ? "visible" : "hidden"}
              exit="exit"
              className={`overflow-hidden ${itemClassName}`}
            >
              {renderItem(item, index)}
            </m.li>
          );
        }

        return (
          <m.div
            key={key}
            layout={!shouldReduceMotion}
            custom={custom}
            variants={MOTION_VARIANTS.listItem}
            initial="hidden"
            animate={inView ? "visible" : "hidden"}
            exit="exit"
            className={`overflow-hidden ${itemClassName}`}
          >
            {renderItem(item, index)}
          </m.div>
        );
      })}
    </AnimatePresence>
  );

  return (
    <div ref={ref}>
      {as === "ul" ? (
        <ul className={className}>{content}</ul>
      ) : (
        <div className={className}>{content}</div>
      )}
    </div>
  );
}
