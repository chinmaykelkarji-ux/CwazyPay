import Link from "next/link";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

type ButtonProps = ComponentProps<typeof Button>;

/**
 * A Button that navigates. Base UI's Button asserts it renders a native
 * <button> unless told otherwise, so `nativeButton={false}` is required
 * when the rendered element is an <a> — otherwise it warns and drops
 * native button semantics.
 */
export function ButtonLink({
  href,
  children,
  variant,
  size,
  className,
  ...props
}: { href: string } & Omit<ButtonProps, "render" | "nativeButton">) {
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      nativeButton={false}
      render={<Link href={href}>{children}</Link>}
      {...props}
    />
  );
}
