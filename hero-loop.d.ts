import type { DetailedHTMLProps, HTMLAttributes } from "react";

type HeroLoopAttrs = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  src: string;
  background?: string;
  transparent?: boolean | "";
  focus?: string;
  fit?: "cover" | "contain";
  mobile?: "auto" | "always" | "never";
  paused?: boolean | "";
  loading?: "lazy" | "eager";
  glass?: "auto" | "lit" | "clear";
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "hero-loop": HeroLoopAttrs;
    }
  }
}
