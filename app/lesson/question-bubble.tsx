import Image from "next/image";

type Props = {
  question: string;
};

export const QuestionBubble = ({ question }: Props) => {
  return (
    <div className="flex items-center gap-x-4 mb-6">
      <Image
        src="/mascot.svg"
        alt="Mascot"
        height={52}
        width={52}
        className="hidden lg:block shrink-0"
      />
      <Image
        src="/mascot.svg"
        alt="Mascot"
        height={38}
        width={38}
        className="block lg:hidden shrink-0"
      />
      <div className="relative py-3 px-4 border border-indigo-200/80 bg-indigo-50/50 rounded-2xl text-sm lg:text-base font-bold text-slate-800 shadow-xs">
        {question}
        <div
          className="absolute -left-2 top-1/2 w-3 h-3 bg-indigo-50 border-l border-b border-indigo-200/80 rotate-45 -translate-y-1/2"
        />
      </div>
    </div>
  );
};
