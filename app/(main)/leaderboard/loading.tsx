import { Skeleton } from "@/components/ui/skeleton";

const Loading = () => {
  return (
    <div className="flex flex-col lg:flex-row-reverse gap-8 lg:gap-10">
      <div className="hidden lg:block w-[368px] space-y-4">
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
      <div className="flex-1">
        <Skeleton className="h-[460px] w-full rounded-3xl" />
      </div>
    </div>
  );
};

export default Loading;
