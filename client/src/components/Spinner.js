import React from "react";

// Small loading spinner (SVG stroke animation) shown inside a button while
// its action runs. Colour defaults to the site's blue.
const Spinner = ({ size = 20, color = "#1976d2" }) => (
  <svg
    viewBox="25 25 50 50"
    width={size}
    height={size}
    aria-hidden="true"
    className="global-spinner"
    style={{ "--spinner-color": color }}
  >
    <circle r="20" cy="50" cx="50" />
  </svg>
);

export default Spinner;
