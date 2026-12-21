import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "bg-[#dc376c] hover:bg-[#c6295b] text-white px-7 h-14",
        ghost: "hover:bg-[#fff0f5] px-4 h-10 text-sm",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof styles> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      data-slot="button"
      className={styles({ variant, className })}
      {...props}
    />
  );
}
