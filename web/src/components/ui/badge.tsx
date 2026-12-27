import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "group/badge squircle inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-(--radius-badge) px-1.5 text-xs/4.5 font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-neutral text-neutral-foreground [a]:hover:bg-accent-active",
        outline: "text-foreground inset-ring inset-ring-border [a]:hover:bg-muted",
        destructive: "bg-critical text-critical-foreground",
        info: "bg-info text-info-foreground",
        success: "bg-success text-success-foreground",
        caution: "bg-caution text-caution-foreground",
        warning: "bg-warning text-warning-foreground",
        magic: "bg-magic text-magic-foreground",
        ghost: "text-muted-foreground hover:bg-neutral",
        link: "text-link hover:underline",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
)

/** How far along something is: an empty, half or full dot before the label. */
type BadgeProgress = "none" | "partial" | "complete"

function BadgePip({ progress }: { progress: BadgeProgress }) {
  return (
    <span
      aria-hidden
      data-progress={progress}
      className="size-2 shrink-0 rounded-[3px] inset-ring-[1.5px] inset-ring-current/80 data-[progress=complete]:bg-current/80 data-[progress=partial]:bg-linear-to-t data-[progress=partial]:from-current/80 data-[progress=partial]:from-50% data-[progress=partial]:to-transparent data-[progress=partial]:to-50%"
    />
  )
}

function Badge({
  className,
  variant = "secondary",
  asChild = false,
  progress,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean
    progress?: BadgeProgress
  }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {progress && !asChild ? (
        <>
          <BadgePip progress={progress} />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  )
}

export { Badge, badgeVariants }
