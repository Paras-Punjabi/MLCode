"use client";
import React, { useRef, useState } from "react";
import type { UserResource } from "@clerk/types";
import { Camera, CheckCircle2, KeyRound, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/auth.context";
import { getMembershipTierInfo } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";

const UserProfile = ({ user }: { user: UserResource }) => {
  const { role } = useAuth();
  const tierInfo = getMembershipTierInfo(role);
  const [name, setName] = useState<string>(user.fullName || "");
  const [username, setUsername] = useState<string>(user.username || "");
  const fileRef = useRef<HTMLInputElement>(null);
  const [profileImage, setProfileImage] = useState<File>();
  const [imageURL, setImageURL] = useState<string>(user.imageUrl);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveChanges = async () => {
    const nameArray: string[] = name.trim().split(/\s+/).filter(Boolean);
    let changes = 0;
    const updates: {
      firstName?: string;
      lastName?: string;
      username?: string;
    } = {};

    if (nameArray.length === 1) {
      updates.firstName = nameArray[0];
      changes++;
    } else if (nameArray.length > 1) {
      updates.firstName = nameArray[0];
      updates.lastName = nameArray.slice(1).join(" ");
      changes += 2;
    }

    if (username !== user?.username) {
      updates.username = username;
      changes++;
    }

    setSavingProfile(true);
    try {
      if (changes) await user?.update(updates);
      if (profileImage) {
        await user?.setProfileImage({ file: profileImage });
      }
      toast.success("Profile updated successfully", {
        position: "bottom-right",
        dismissible: true,
      });
    } catch (err) {
      console.error(err);
      toast.error("Failed to update profile", {
        position: "bottom-right",
        dismissible: true,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match", {
        position: "bottom-right",
        dismissible: true,
      });
      return;
    }
    setSavingPassword(true);
    try {
      await user?.updatePassword({
        currentPassword: currentPassword,
        newPassword: newPassword,
        signOutOfOtherSessions: true,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password changed successfully", {
        position: "bottom-right",
        dismissible: true,
      });
    } catch (err) {
      console.error(err);
      toast.error("Failed to update password", {
        position: "bottom-right",
        dismissible: true,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const selectProfileImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length === 0) return;
    const file = e.target.files?.[0];
    const fr = new FileReader();
    fr.onloadend = () => {
      setImageURL(fr.result as string);
    };
    if (file) {
      setProfileImage(file);
      fr.readAsDataURL(file);
    }
  };

  return (
    <div className="flex-1 space-y-6">
      <Card>
        <CardHeader className="border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <UserIcon className="size-5 text-primary" />
              User Profile
            </CardTitle>
            <CardDescription>
              Update your avatar, display name, and public username.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <Badge
              variant="outline"
              className={`text-xs font-semibold ${tierInfo.badgeClass}`}
            >
              {tierInfo.label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Max {tierInfo.maxNotebooks} notebook
              {tierInfo.maxNotebooks === 1 ? "" : "s"}
            </span>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="mb-6 flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:gap-8">
            <div className="relative shrink-0">
              <Avatar className="size-28 border-2 border-primary/30 shadow-md">
                <AvatarImage src={imageURL} alt={name} />
              </Avatar>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                ref={fileRef}
                onChange={selectProfileImage}
              />
              <button
                type="button"
                aria-label="Change profile photo"
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-0 right-0 flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105"
              >
                <Camera className="size-4" />
              </button>
            </div>

            <div className="w-full flex-1 space-y-4">
              <div>
                <h3 className="text-lg font-semibold">
                  {name || username || "MLCode User"}
                </h3>
                {username && (
                  <p className="text-sm text-muted-foreground">@{username}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  disabled={true}
                  type="email"
                  value={
                    user?.primaryEmailAddress
                      ? String(user.primaryEmailAddress)
                      : ""
                  }
                  className="opacity-70"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <Button
              onClick={handleSaveChanges}
              disabled={savingProfile}
              className="cursor-pointer"
            >
              {savingProfile ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {user?.passwordEnabled && (
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-xl">
              <KeyRound className="size-5 text-primary" />
              Change Password
            </CardTitle>
            <CardDescription>
              Updating your password will sign out your other active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="current-password">Current Password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>
            {newPassword !== "" && (
              <p
                className={`flex items-center gap-1.5 text-xs font-medium ${
                  newPassword === confirmPassword
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                <CheckCircle2 className="size-3.5" />
                {newPassword === confirmPassword
                  ? "Passwords match"
                  : "Passwords do not match"}
              </p>
            )}
            <div className="flex justify-end border-t border-border pt-4">
              <Button
                onClick={handleSavePassword}
                disabled={savingPassword}
                className="cursor-pointer"
              >
                {savingPassword ? "Updating..." : "Save Password"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default UserProfile;
