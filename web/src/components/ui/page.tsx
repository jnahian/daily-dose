import * as React from "react"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const pageWidths = {
  narrow: "max-w-[47.5rem]",
  default: "max-w-[62rem]",
  full: "max-w-none",
}

function Page({
  className,
  width = "full",
  ...props
}: React.ComponentProps<"div"> & { width?: keyof typeof pageWidths }) {
  return (
    <div
      data-slot="page"
      className={cn(
        "@container/page mx-auto flex w-full flex-col gap-4 px-4 pb-8",
        pageWidths[width],
        className
      )}
      {...props}
    />
  )
}

/** Sticky bar: icon and title on the left, page actions on the right. */
function PageHeader({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "sticky top-0 z-20 -mx-4 flex min-h-13 flex-wrap items-center gap-2 bg-background px-4 pt-3 pb-3",
        className
      )}
      {...props}
    />
  )
}

function PageTitle({
  className,
  asChild,
  ...props
}: React.ComponentProps<"h1"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "h1"
  return (
    <Comp
      data-slot="page-title"
      className={cn(
        "flex min-w-0 items-center gap-2 text-sm font-medium [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function PageActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-actions"
      className={cn("ml-auto flex items-center gap-1.5", className)}
      {...props}
    />
  )
}

/** The large title that opens a detail or settings page. */
function PageHeading({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      data-slot="page-heading"
      className={cn(
        "flex flex-wrap items-center gap-3 text-[1.625rem]/8 font-medium tracking-[-0.02em] text-balance",
        className
      )}
      {...props}
    />
  )
}

/** Main column with an optional aside that drops below on narrow containers. */
function PageLayout({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-layout"
      className={cn(
        "grid items-start gap-x-12 gap-y-8 has-[>[data-slot=page-aside]]:@3xl/page:grid-cols-[minmax(0,1fr)_17.5rem]",
        className
      )}
      {...props}
    />
  )
}

function PageMain({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-main"
      className={cn("flex min-w-0 flex-col gap-8", className)}
      {...props}
    />
  )
}

function PageAside({ className, ...props }: React.ComponentProps<"aside">) {
  return (
    <aside
      data-slot="page-aside"
      className={cn(
        "flex min-w-0 flex-col *:border-b *:border-divider *:py-4 *:first:pt-0 *:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

/** A titled group. Put a Card inside it; the title sits above, not in, the card. */
function Section({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      data-slot="section"
      className={cn("flex flex-col gap-3.5", className)}
      {...props}
    />
  )
}

function SectionHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="section-header"
      className={cn("flex flex-wrap items-center gap-x-2", className)}
      {...props}
    />
  )
}

function SectionTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="section-title"
      className={cn(
        "flex items-center gap-2 text-base/5.5 font-medium",
        className
      )}
      {...props}
    />
  )
}

function SectionDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="section-description"
      className={cn("basis-full text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Page,
  PageHeader,
  PageTitle,
  PageActions,
  PageHeading,
  PageLayout,
  PageMain,
  PageAside,
  Section,
  SectionHeader,
  SectionTitle,
  SectionDescription,
}
