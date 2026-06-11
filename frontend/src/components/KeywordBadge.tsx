interface Props {
  keyword: string;
  covered: boolean;
}

export default function KeywordBadge({ keyword, covered }: Props) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
        covered
          ? "bg-green-100 text-green-700"
          : "bg-gray-100 text-gray-500"
      }`}
    >
      {keyword}
    </span>
  );
}
