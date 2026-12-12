import { useEffect, useState } from "react";
import { fetchImageStatus } from "../../../api/images";

/** Whether the server has a picture provider ready. False until it says so, and when it can't be reached. */
export function useImagesAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    fetchImageStatus()
      .then((s) => live && setAvailable(s.available))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, []);
  return available;
}
