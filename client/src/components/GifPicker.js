import {
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useRef, useState } from "react";
import Close from "@mui/icons-material/Close";
import Gif from "@mui/icons-material/Gif";
import Search from "@mui/icons-material/Search";
import HorizontalStack from "./util/HorizontalStack";

const GIPHY_KEY = process.env.REACT_APP_GIPHY_API_KEY;
const API = "https://api.giphy.com/v1/gifs";

// GIF picker powered by the free GIPHY API.
// Requires REACT_APP_GIPHY_API_KEY in client/.env
// (free key: https://developers.giphy.com)
const GifPicker = ({ onSelect, size = 20 }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const debounceRef = useRef(null);

  const search = async (q) => {
    if (!GIPHY_KEY) {
      setError("Missing REACT_APP_GIPHY_API_KEY in .env");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const endpoint = q ? "search" : "trending";
      const params = new URLSearchParams({
        api_key: GIPHY_KEY,
        limit: "24",
        rating: "pg-13",
      });
      if (q) params.set("q", q);
      const res = await fetch(`${API}/${endpoint}?${params}`);
      const json = await res.json();
      setGifs(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      console.log(err);
      setError("Failed to load GIFs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) search("");
  }, [open]);

  // Debounced search as the user types
  useEffect(() => {
    if (!open) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(query.trim()), 400);
    return () => clearTimeout(debounceRef.current);
  }, [query, open]);

  const pick = (gif) => {
    const url =
      gif && gif.images && gif.images.fixed_height && gif.images.fixed_height.url;
    if (url) onSelect(url);
    setOpen(false);
  };

  return (
    <>
      <Tooltip title="Add a GIF" arrow>
        <span>
          <IconButton
            size="small"
            onClick={() => setOpen(true)}
            aria-label="Add a GIF"
          >
            <Gif sx={{ fontSize: size }} />
          </IconButton>
        </span>
      </Tooltip>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <HorizontalStack justifyContent="space-between" alignItems="center">
            <HorizontalStack spacing={1} alignItems="center">
              <Gif sx={{ fontSize: 22 }} />
              <Box>
                <Typography variant="h6" component="div">
                  GIFs
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Search and pick a GIF to insert in your post
                </Typography>
              </Box>
            </HorizontalStack>
            <IconButton
              size="small"
              onClick={() => setOpen(false)}
              aria-label="Close GIF picker"
            >
              <Close />
            </IconButton>
          </HorizontalStack>
        </DialogTitle>
        <DialogContent dividers sx={{ pt: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search GIFs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <Search
                  sx={{ mr: 1, opacity: 0.6, fontSize: 18 }}
                />
              ),
            }}
            sx={{ mb: 2, bgcolor: "white" }}
          />

          {error && (
            <Typography color="error" variant="body2" sx={{ mb: 2 }}>
              {error}
            </Typography>
          )}

          {loading ? (
            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                py: 6,
              }}
            >
              <CircularProgress size={32} />
            </Box>
          ) : gifs.length === 0 ? (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
                py: 6,
                color: "text.secondary",
              }}
            >
              <Gif sx={{ fontSize: 40 }} />
              <Typography variant="body2">No GIFs found</Typography>
            </Box>
          ) : (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
                gap: 1,
              }}
            >
              {gifs.map((gif) => (
                <Tooltip
                  key={gif.id}
                  title={gif.title || "GIF"}
                  arrow
                  placement="top"
                >
                  <Box
                    component="button"
                    type="button"
                    onClick={() => pick(gif)}
                    sx={{
                      padding: 0,
                      border: "1px solid",
                      borderColor: "grey.200",
                      borderRadius: 2,
                      overflow: "hidden",
                      cursor: "pointer",
                      background: "none",
                      transition: "all 0.15s ease",
                      "&:hover": {
                        borderColor: "primary.main",
                        transform: "scale(1.03)",
                        boxShadow: 2,
                      },
                    }}
                  >
                    <img
                      src={gif.images.fixed_height_small.url}
                      alt={gif.title || "GIF"}
                      loading="lazy"
                      style={{ width: "100%", display: "block" }}
                    />
                  </Box>
                </Tooltip>
              ))}
            </Box>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default GifPicker;
