import { useQuery } from "@tanstack/react-query";
import { healthQueryOptions } from "./api";
import { useApplySettings } from "./features/settings/hooks/useApplySettings";
import TopAppBar from "./features/topbar/components/TopAppBar";
import WhiteboardEditor from "./features/whiteboard/components/WhiteboardEditor";

const App = () => {
  useApplySettings();
  useQuery(healthQueryOptions);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-background text-foreground">
      <TopAppBar />
      <div className="relative flex flex-1 min-h-0 min-w-0">
        <WhiteboardEditor />
      </div>
    </div>
  );
};

export default App;
