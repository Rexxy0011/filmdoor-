const BlurCircle = ({
  top = "auto",
  left = "auto",
  right = "auto",
  bottom = "auto",
}) => {
  return (
    <div
      className="absolute -z-50 h-58 w-58 aspect-square rounded-full blur-3xl"
      style={{
        top,
        left,
        right,
        bottom,
        backgroundColor: "rgba(248, 69, 101, 0.3)", // bg-primary with 30% opacity
      }}
    ></div>
  );
};
export default BlurCircle;
