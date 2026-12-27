import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("squircle animate-pulse rounded-(--radius-badge) bg-accent", className)}
      {...props}
    />
  )
}

export { Skeleton }
