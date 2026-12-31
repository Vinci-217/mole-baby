// Raw GitHack redirects image requests to raw.githubusercontent.com.
// Ask for CORS before the game reads the pixels of its animation sheets.
if (location.hostname === "raw.githack.com" || location.hostname === "rawcdn.githack.com") {
  window.Image = new Proxy(window.Image, {
    construct(ImageConstructor, args, newTarget) {
      const image = Reflect.construct(ImageConstructor, args, newTarget);
      image.crossOrigin = "anonymous";
      return image;
    }
  });
}
