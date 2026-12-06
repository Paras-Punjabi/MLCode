"use client";

import useAxios from "@/hooks/useAxios";
import {
  useAuth as useClerkAuth,
  useUser as useClerkUser,
  useClerk,
  useUser,
} from "@clerk/nextjs";
import { SignOut, UserResource } from "@clerk/types";
import { AxiosError } from "axios";
import { createContext, useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import { getApiErrorMessage, getMembershipTierInfo, isRequestCanceled } from "@/lib/utils";

export const AuthContext = createContext<{
  signOut: SignOut;
  isSignedIn: boolean;
  isAdmin: boolean;
  isProMember: boolean;
  role: string | null;
  user?: UserResource | null;
}>({
  signOut: () =>
    Promise.reject(
      new Error("AuthContext: signout called outside of AuthProvider"),
    ),
  isSignedIn: false,
  isAdmin: false,
  isProMember: false,
  role: null,
});

const AuthProvider = (props: React.PropsWithChildren) => {
  const { sessionClaims, getToken } = useClerkAuth();
  const { signOut } = useClerk();
  const { isSignedIn, user } = useClerkUser();
  const [role, setRole] = useState<string | null>(null);
  const [_, syncUser] = useAxios(
    {
      url: "/auth/sync-user",
      method: "PUT",
    },
    { manual: true, autoCancel: false },
  );

  const isMLCodeUser = sessionClaims?.metadata?.isMLCodeUser;

  useEffect(() => {
    if (!isSignedIn || !!isMLCodeUser) return;

    const sync = async () => {
      try {
        await syncUser();
        await getToken({ skipCache: true });
      } catch (error) {
        if (isRequestCanceled(error)) return;
        if (error instanceof AxiosError) {
          toast.error(
            getApiErrorMessage(
              error,
              "An error occured while login. Please try again!",
            ),
          );
          await signOut();
        }
      }
    };
    sync();
  }, [isSignedIn]);

  useEffect(() => {
    if (!isSignedIn || !user) return;
    let cancelled = false;

    user
      .getOrganizationMemberships()
      .then((data) => {
        if (!cancelled) {
          const memberships = data.data ?? [];
          const adminMembership = memberships.find(
            (item) => item.roleName === "Admin" || item.role === "org:admin",
          );
          const proMembership = memberships.find(
            (item) =>
              item.role === "org:pro_member" ||
              item.roleName?.toLowerCase().includes("pro"),
          );
          const metadataRole =
            typeof user.publicMetadata?.role === "string"
              ? user.publicMetadata.role
              : null;
          const resolvedRole =
            adminMembership?.role ??
            proMembership?.role ??
            memberships[0]?.role ??
            memberships[0]?.roleName ??
            metadataRole;
          setRole(resolvedRole);
        }
      })
      .catch((err) => {
        console.error("Failed to check user membership:", err);
        if (!cancelled) {
          const metadataRole =
            typeof user.publicMetadata?.role === "string"
              ? user.publicMetadata.role
              : null;
          setRole(metadataRole);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, user]);

  const tierInfo = getMembershipTierInfo(role);

  return (
    <AuthContext.Provider
      value={{
        signOut,
        isSignedIn: !!isSignedIn && !!isMLCodeUser,
        isAdmin: !!isSignedIn && tierInfo.tier === "admin",
        isProMember:
          !!isSignedIn &&
          (tierInfo.tier === "pro" || tierInfo.tier === "admin"),
        role: isSignedIn ? role : null,
        user,
      }}
    >
      {props.children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const auth = useContext(AuthContext);
  return auth;
};

export default AuthProvider;
