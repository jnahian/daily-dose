import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"
import { Loader2Icon } from "lucide-react"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-full text-xs/4 font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,box-shadow,scale,color] duration-400 ease-(--ease-emphasized) select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid active:scale-[0.97] disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary bg-(image:--gloss) text-primary-foreground shadow-(--elevation-primary) hover:bg-primary-hover hover:text-primary-foreground/85 aria-expanded:text-primary-foreground/85 disabled:bg-disabled disabled:bg-none disabled:text-white disabled:shadow-none dark:disabled:text-disabled-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-active aria-expanded:bg-secondary-active aria-pressed:bg-secondary-active aria-pressed:shadow-(--elevation-pressed) disabled:bg-neutral disabled:text-disabled-foreground",
        outline:
          "bg-background text-foreground shadow-(--elevation-page-button) hover:bg-muted active:bg-accent aria-expanded:bg-accent disabled:text-disabled-foreground dark:bg-card dark:hover:bg-accent",
        ghost:
          "text-foreground hover:bg-neutral active:bg-accent-active aria-expanded:bg-accent-active aria-pressed:bg-accent-active disabled:text-disabled-foreground",
        destructive:
          "bg-destructive bg-(image:--gloss) text-destructive-foreground shadow-(--elevation-destructive) hover:bg-destructive-hover disabled:bg-disabled disabled:bg-none disabled:text-white disabled:shadow-none dark:disabled:text-disabled-foreground",
        "destructive-subtle":
          "bg-critical-surface text-critical-foreground hover:bg-critical active:bg-critical-border disabled:bg-neutral disabled:text-disabled-foreground",
        link: "rounded-sm text-link hover:text-link-hover hover:underline active:scale-100 disabled:text-disabled-foreground",
      },
      size: {
        default:
          "h-7 gap-1 px-3 has-[>svg:first-child]:pl-2 has-[>svg:last-child]:pr-2 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-5 gap-0.5 px-2 text-[0.6875rem]/3.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-6 gap-1 px-2.5 has-[>svg:first-child]:pl-1.5 has-[>svg:last-child]:pr-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-8 gap-1.5 px-3.5 text-sm has-[>svg:first-child]:pl-2.5 has-[>svg:last-child]:pr-2.5",
        icon: "size-7",
        "icon-xs": "size-5 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-8",
      },
    },
    compoundVariants: [{ variant: "link", className: "h-auto px-0" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Swaps the label for a spinner without changing the button's width. */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <span className="invisible contents">{children}</span>
          <span className="absolute inset-0 grid place-items-center">
            <Loader2Icon className="animate-spin" />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
