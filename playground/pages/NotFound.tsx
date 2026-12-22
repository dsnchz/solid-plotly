import { withBase } from "../paths";

export const NotFound = () => {
  return (
    <div class="h-full flex flex-col items-center justify-center">
      <h1 class="text-5xl mb-3">Page Not Found</h1>
      <p class="mb-4">We cannot find the page you are looking for.</p>
      <a
        href={withBase("/")}
        class="h-10 px-4 py-2 inline-flex items-center justify-center rounded-md text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
      >
        Home
      </a>
    </div>
  );
};
