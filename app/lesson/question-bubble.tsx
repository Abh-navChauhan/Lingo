import Image from "next/image";

type Props = {
  question: string;
};

export const QuestionBubble = ({ question }: Props) => {
  return (
    <div className="flex items-center gap-x-4 mb-6">
      <Image
        src="/mascot.svg"
        alt="Lingo"
        height={44}
        width={44}
        className="shrink-0"
      />
      <div className="py-3 px-4 border border-[#163829]/20 bg-[#EFE3CE] rounded-2xl text-base font-bold text-black shadow-xs">
        {question}
      </div>
    </div>
  );
};
