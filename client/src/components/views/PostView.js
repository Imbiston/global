import { Container, Stack } from "@mui/material";
import React, { useEffect, useState } from "react";
import GoBack from "../GoBack";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import PostCard from "../PostCard";
import Sidebar from "../Sidebar";
import { useParams } from "react-router-dom";
import { getPost } from "../../api/posts";
import { PostCardSkeleton } from "../SkeletonLoader";
import Comments from "../Comments";
import ErrorAlert from "../ErrorAlert";
import { isLoggedIn } from "../../helpers/authHelper";
import { setPageTitle } from "../../helpers/pageTitle";
import { useI18n } from "../../helpers/i18n";
import { postTitleFromContent } from "../../helpers/postText";

const PostView = () => {
  const params = useParams();
  const { t } = useI18n();

  const [post, setPost] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const user = isLoggedIn();

  const fetchPost = async () => {
    setLoading(true);
    const data = await getPost(params.id, user && user.token);
    if (data.error) {
      setError(data.error);
    } else {
      setPost(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPost();
  }, [params.id]);

  // Browser tab shows the beginning of the post once loaded
  useEffect(() => {
    if (post) {
      // Never use an image/GIF/media markdown as the title.
      setPageTitle(postTitleFromContent(post.content, t("postView.pageTitle")));
    } else if (!loading) {
      setPageTitle(t("postView.pageTitle"));
    }
  }, [post, loading]);

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        left={
          loading ? (
            <PostCardSkeleton />
          ) : post ? (
            <Stack spacing={0}>
              <GoBack />
              <PostCard post={post} key={post._id} hideTrending />

              <Comments />
            </Stack>
          ) : (
            error && <ErrorAlert error={error} />
          )
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default PostView;
