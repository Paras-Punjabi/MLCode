import BrandLogo from "./BrandLogo";

const Footer = () => {
  return (
    <footer className="mt-auto border-t border-border py-6 px-4 sm:px-8">
      <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4 md:gap-6">
        <div className="flex items-center gap-2">
          <BrandLogo className="size-10 sm:size-12 text-primary" />
          <span className="text-xl sm:text-2xl mx-1 font-semibold text-primary">
            MLCode
          </span>
        </div>
        <p className="text-sm sm:text-base text-center md:text-right text-muted-foreground">
          © {new Date().getFullYear()} MLCode. Master machine learning through
          practice.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
