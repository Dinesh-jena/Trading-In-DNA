import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./AuthContext.jsx";
import { SocketProvider } from "./SocketContext.jsx";

export function AppProviders({ children }) {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>{children}</SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
