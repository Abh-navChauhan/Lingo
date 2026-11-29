import { Skeleton } from "@/components/ui/skeleton";

const Loading = () => {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F8FAFC] p-6">
      <div className="max-w-[960px] mx-auto w-full pt-4 flex items-center gap-x-5">
        <Skeleton className="h-8 w-8 rounded-xl" />
        <Skeleton className="h-3 flex-1 rounded-full" />
        <Skeleton className="h-8 w-16 rounded-full" />
      </div>
      <div className="max-w-[660px] mx-auto w-full">
        <Skeleton className="h-[340px] w-full rounded-3xl" />
      </div>
      <div className="max-w-[960px] mx-auto w-full pb-4">
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    </div>
  );
};

export default Loading;
