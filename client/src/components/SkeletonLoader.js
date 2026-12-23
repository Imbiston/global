import { Box, Card, Skeleton, Stack } from "@mui/material";
import React from "react";
import HorizontalStack from "./util/HorizontalStack";

const postCardSx = {
  padding: 0,
  borderLeft: "none",
  borderRight: "none",
  borderRadius: 0,
  borderBottom: 1,
  borderColor: "divider",
};

const Skel = (props) => <Skeleton animation="wave" {...props} />;

export const PostCardSkeleton = () => (
  <Card sx={postCardSx} className="post-card">
    <Box sx={{ p: 2, width: "100%" }}>
      <HorizontalStack justifyContent="space-between">
        <HorizontalStack spacing={1.5} sx={{ minWidth: 0, flex: 1 }}>
          <Skel variant="circular" width={42} height={42} />
          <Stack spacing={0} sx={{ minWidth: 0 }}>
            <HorizontalStack spacing={0.75}>
              <Skel variant="text" width={110} sx={{ fontSize: 17 }} />
              <Skel variant="rounded" width={14} height={14} />
              <Skel variant="text" width={60} sx={{ fontSize: 13 }} />
            </HorizontalStack>
            <Skel variant="text" width={90} sx={{ fontSize: 13 }} />
          </Stack>
        </HorizontalStack>
        <Skel variant="rounded" width={34} height={34} />
      </HorizontalStack>
      <Skel variant="text" width="55%" height={30} sx={{ mt: 1.5 }} />
      <Skel variant="text" />
      <Skel variant="text" />
      <Skel variant="text" width="75%" />
      <HorizontalStack justifyContent="space-between" sx={{ mt: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skel
            key={i}
            variant="rounded"
            width={34}
            height={16}
            sx={{ flex: 1, maxWidth: 44 }}
          />
        ))}
      </HorizontalStack>
    </Box>
  </Card>
);

export const PostFeedSkeleton = ({ count = 3 }) => (
  <Stack spacing={0}>
    {Array.from({ length: count }).map((_, i) => (
      <PostCardSkeleton key={i} />
    ))}
  </Stack>
);

export const CommentSkeleton = () => (
  <HorizontalStack alignItems="flex-start" spacing={1.5} sx={{ py: 1.5 }}>
    <Skel variant="circular" width={42} height={42} />
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <HorizontalStack spacing={0.75}>
        <Skel variant="text" width={100} sx={{ fontSize: 15 }} />
        <Skel variant="text" width={50} sx={{ fontSize: 13 }} />
      </HorizontalStack>
      <Skel variant="text" width="85%" sx={{ fontSize: 13 }} />
      <Skel variant="text" />
      <Skel variant="text" width="70%" />
    </Box>
  </HorizontalStack>
);

export const CommentFeedSkeleton = ({ count = 4 }) => (
  <Stack spacing={0}>
    {Array.from({ length: count }).map((_, i) => (
      <CommentSkeleton key={i} />
    ))}
  </Stack>
);

export const UserEntrySkeleton = () => (
  <HorizontalStack
    justifyContent="space-between"
    sx={{ py: 1, px: 1 }}
  >
    <HorizontalStack spacing={1.5} sx={{ minWidth: 0, flex: 1 }}>
      <Skel variant="circular" width={42} height={42} />
      <Stack spacing={0} sx={{ minWidth: 0 }}>
        <HorizontalStack spacing={0.5}>
          <Skel variant="text" width={110} sx={{ fontSize: 14 }} />
          <Skel variant="rounded" width={14} height={14} />
        </HorizontalStack>
        <Skel variant="text" width={90} sx={{ fontSize: 13 }} />
      </Stack>
    </HorizontalStack>
    <Skel variant="rounded" width={76} height={32} sx={{ flexShrink: 0 }} />
  </HorizontalStack>
);

export const UserFeedSkeleton = ({ count = 5 }) => (
  <Stack spacing={0}>
    {Array.from({ length: count }).map((_, i) => (
      <UserEntrySkeleton key={i} />
    ))}
  </Stack>
);

export const ConversationSkeleton = () => (
  <HorizontalStack spacing={2} sx={{ px: 2, py: 1.5 }}>
    <Skel variant="circular" width={45} height={45} />
    <Box sx={{ flex: 1 }}>
      <Skel variant="text" width="50%" />
      <Skel variant="text" width="80%" />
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
    <Skel
      variant="rounded"
      width={mine ? "35%" : "55%"}
      height={36}
      sx={{ borderRadius: 2 }}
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
    <Stack spacing={0} sx={{ alignItems: "stretch" }}>
      <Skel
        variant="rectangular"
        sx={{ width: "100%", height: { xs: 72, lg: 160 } }}
      />
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          px: 2,
          mt: -5,
          position: "relative",
          zIndex: 1,
        }}
      >
        <Skel
          variant="circular"
          width={96}
          height={96}
          sx={{ border: "4px solid", borderColor: "background.paper" }}
        />
        <Skel variant="rounded" width={110} height={32} />
      </Box>
      <Box sx={{ px: 2, pb: 2, pt: 1 }}>
        <HorizontalStack spacing={0.75}>
          <Skel variant="text" width={140} sx={{ fontSize: 20 }} />
          <Skel variant="rounded" width={18} height={18} />
        </HorizontalStack>
        <Skel variant="text" width={110} sx={{ fontSize: 13 }} />
        <Skel variant="text" width="80%" sx={{ mt: 1.5 }} />
        <Skel variant="text" width="55%" sx={{ mt: 0.5 }} />
        <HorizontalStack spacing={3} sx={{ mt: 2 }}>
          <Skel variant="text" width={90} sx={{ fontSize: 13 }} />
          <Skel variant="text" width={100} sx={{ fontSize: 13 }} />
          <Skel variant="text" width={70} sx={{ fontSize: 13 }} />
          <Skel variant="text" width={80} sx={{ fontSize: 13 }} />
        </HorizontalStack>
      </Box>
    </Stack>
  </Card>
);

export const NotificationSkeleton = () => (
  <HorizontalStack spacing={2} sx={{ px: 2, py: 1.5, alignItems: "flex-start" }}>
    <Skel variant="circular" width={40} height={40} />
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Skel variant="text" width="60%" />
      <Skel variant="text" width="40%" sx={{ fontSize: 12 }} />
    </Box>
  </HorizontalStack>
);

export const NotificationFeedSkeleton = ({ count = 5 }) => (
  <Stack spacing={0} sx={{ borderTop: 1, borderColor: "divider" }}>
    {Array.from({ length: count }).map((_, i) => (
      <NotificationSkeleton key={i} />
    ))}
  </Stack>
);
