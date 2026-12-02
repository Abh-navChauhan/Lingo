import { Skeleton } from "@/components/ui/skeleton";

const Loading = () => {
  return (
    <div className="max-w-[760px] mx-auto space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-44" />
      </div>
      <Skeleton className="h-[340px] w-full rounded-3xl" />
    </div>
  );
};

export default Loading;
