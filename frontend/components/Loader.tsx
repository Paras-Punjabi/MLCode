import { Spinner } from "@/components/ui/spinner";

const Loader = () => {
  return (
    <div className="flex flex-1 w-full min-h-[60vh] items-center justify-center">
      <Spinner className="size-12 text-primary" />
    </div>
  );
};

export default Loader;
