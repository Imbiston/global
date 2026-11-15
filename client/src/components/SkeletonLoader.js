import { Box, Card, Skeleton, Stack } from "@mui/material";
import React from "react";
import HorizontalStack from "./util/HorizontalStack";

export const PostCardSkeleton = () => (
  <Card sx={{ padding: 0 }} className="post-card">
    <Box>
      <HorizontalStack spacing={0} alignItems="initial">
        <Stack
          justifyContent="space-between"
          alignItems="center"
          spacing={1}
          sx={{
            backgroundColor: "grey.100",
            width: "50px",
            p: 1,
          }}
        >
          <Skeleton variant="circular" width={24} height={24} />
          <Skeleton variant="text" width={18} />
        </Stack>
        <Box sx={{ flex: 1, p: 2 }}>
          <HorizontalStack justifyContent="space-between">
            <HorizontalStack spacing={1}>
              <Skeleton variant="circular" width={30} height={30} />
              <Box>
                <Skeleton variant="text" width={110} />
                <Skeleton variant="text" width={60} />
              </Box>
            </HorizontalStack>
            <Skeleton variant="rounded" width={42} height={24} />
          </HorizontalStack>
          <Skeleton variant="text" width="55%" height={28} sx={{ mt: 1 }} />
          <Skeleton variant="text" />
          <Skeleton variant="text" />
          <Skeleton variant="text" width="75%" />
          <HorizontalStack sx={{ mt: 2 }}>
            <Skeleton variant="rounded" width={70} height={22} />
          </HorizontalStack>
        </Box>
      </HorizontalStack>
    </Box>
  </Card>
);

export const PostFeedSkeleton = ({ count = 3 }) => (
  <Stack spacing={2}>
    {Array.from({ length: count }).map((_, i) => (
      <PostCardSkeleton key={i} />
    ))}
  </Stack>
);

export const CommentSkeleton = () => (
  <HorizontalStack alignItems="flex-start" spacing={1} sx={{ py: 0.5 }}>
    <Skeleton variant="circular" width={30} height={30} />
    <Box sx={{ flex: 1 }}>
      <Skeleton variant="text" width="30%" />
      <Skeleton variant="text" />
      <Skeleton variant="text" width="70%" />
    </Box>
  </HorizontalStack>
);

export const CommentFeedSkeleton = ({ count = 4 }) => (
  <Stack spacing={1.5}>
    {Array.from({ length: count }).map((_, i) => (
      <CommentSkeleton key={i} />
    ))}
  </Stack>
);

export const UserEntrySkeleton = () => (
  <HorizontalStack justifyContent="space-between">
    <HorizontalStack spacing={1}>
      <Skeleton variant="circular" width={30} height={30} />
      <Skeleton variant="text" width={120} />
    </HorizontalStack>
    <HorizontalStack spacing={1}>
      <Skeleton variant="rounded" width={24} height={24} />
      <Skeleton variant="text" width={40} />
    </HorizontalStack>
  </HorizontalStack>
);

export const UserFeedSkeleton = ({ count = 5 }) => (
  <Stack spacing={2}>
    {Array.from({ length: count }).map((_, i) => (
      <UserEntrySkeleton key={i} />
    ))}
  </Stack>
);

export const ConversationSkeleton = () => (
  <HorizontalStack spacing={2} sx={{ px: 2, py: 1.5 }}>
    <Skeleton variant="circular" width={45} height={45} />
    <Box sx={{ flex: 1 }}>
      <Skeleton variant="text" width="50%" />
      <Skeleton variant="text" width="80%" />
    </Box>
  </HorizontalStack>
);

export const ConversationFeedSkeleton = ({ count = 6 }) => (
  <Stack>
    {Array.from({ length: count }).map((_, i) => (
      <ConversationSkeleton key={i} />
    ))}
  </Stack>
);

export const MessageSkeleton = ({ mine }) => (
  <HorizontalStack
    justifyContent={mine ? "flex-end" : "flex-start"}
    sx={{ mb: 1 }}
  >
    <Skeleton
      variant="rounded"
      width={mine ? "35%" : "55%"}
      height={36}
      sx={{ borderRadius: 3 }}
    />
  </HorizontalStack>
);

export const MessageFeedSkeleton = ({ count = 6 }) => (
  <Stack sx={{ p: 1 }}>
    {Array.from({ length: count }).map((_, i) => (
      <MessageSkeleton key={i} mine={i % 2 === 0} />
    ))}
  </Stack>
);

export const ProfileSkeleton = () => (
  <Card>
    <Stack spacing={2}>
      <HorizontalStack spacing={2} alignItems="flex-start">
        <Skeleton variant="circular" width={80} height={80} />
        <Box sx={{ flex: 1 }}>
          <Skeleton variant="text" width="40%" height={32} />
          <Skeleton variant="text" width="65%" />
          <Skeleton variant="text" width="50%" />
        </Box>
      </HorizontalStack>
      <Skeleton variant="rounded" width="100%" height={56} />
      <HorizontalStack spacing={3}>
        <Skeleton variant="text" width={90} />
        <Skeleton variant="text" width={90} />
        <Skeleton variant="text" width={70} />
        <Skeleton variant="text" width={70} />
      </HorizontalStack>
    </Stack>
  </Card>
);
