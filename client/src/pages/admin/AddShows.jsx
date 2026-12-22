import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CheckIcon, XIcon, PlusIcon } from "lucide-react";
import Title from "./Title";
import Loading from "../../components/Loading";
import ModernSelect from "../../components/ModernSelect";
import {
  isDemoReadOnlyError,
  showDemoReadOnlyToast,
  useApi,
} from "../../lib/api";
import { THEATERS, getTheaterById } from "../../lib/theaters";

const AddShows = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const api = useApi();
  const [nowPlaying, setNowPlaying] = useState(null);
  const [selected, setSelected] = useState(null);
  const [theaterId, setTheaterId] = useState(THEATERS[0].id);
  const [screen, setScreen] = useState("Screen 1");
  const [price, setPrice] = useState("");
  const [dateTimeInput, setDateTimeInput] = useState("");
  const [entries, setEntries] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api("/api/admin/tmdb/now-playing")
      .then((d) => setNowPlaying(d.movies || []))
      .catch(() => setNowPlaying([]));
  }, [api]);

  const addDateTime = () => {
    if (!dateTimeInput) return;
    const [date, time] = dateTimeInput.split("T");
    if (!date || !time) return;
    setEntries((prev) => {
      const times = new Set(prev[date] || []);
      times.add(time);
      return { ...prev, [date]: [...times].sort() };
    });
    setDateTimeInput("");
  };

  const removeEntry = (date, time) =>
    setEntries((prev) => {
      const next = { ...prev };
      next[date] = (next[date] || []).filter((t) => t !== time);
      if (!next[date].length) delete next[date];
      return next;
    });

  const canSubmit = useMemo(
    () => selected && Number(price) > 0 && Object.keys(entries).length > 0,
    [selected, price, entries]
  );

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await api("/api/admin/shows", {
        method: "POST",
        body: {
          tmdbId: selected._id,
          theaterId,
          screen,
          showsInput: entries,
          showPrice: Number(price),
        },
      });
      toast.success(
        res.skipped
          ? `Added ${res.created} show(s) (${res.skipped} past/duplicate skipped)`
          : `Added ${res.created} show(s)`
      );
      setSelected(null);
      setPrice("");
      setEntries({});
    } catch (e) {
      if (isDemoReadOnlyError(e)) {
        showDemoReadOnlyToast(e);
      } else {
        toast.error(e.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (nowPlaying === null) return <Loading />;

  return (
    <>
      <Title text1="Add" text2="Shows" />

      <p className="mt-6 mb-2 text-sm text-gray-300">Pick a movie (TMDB now-playing)</p>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {nowPlaying.map((m) => {
          const active = selected?._id === m._id;
          return (
            <button
              key={m._id}
              onClick={() => setSelected(m)}
              className={`flex-shrink-0 w-36 relative rounded-md overflow-hidden border ${
                active ? "border-[#F84565]" : "border-transparent"
              }`}
            >
              <img
                src={m.poster_path}
                alt={m.title}
                className="w-full aspect-[2/3] object-cover"
              />
              <div className="p-2 text-left">
                <p className="text-xs truncate">{m.title}</p>
                <p className="text-[10px] text-gray-400">
                  {(m.release_date || "").split("-")[0]}
                </p>
              </div>
              {active && (
                <div className="absolute top-1 right-1 bg-[#F84565] rounded-full p-1">
                  <CheckIcon className="w-3 h-3 text-white" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2 max-w-3xl">
        <div>
          <label className="text-sm text-gray-300 block mb-1">Cinema</label>
          <ModernSelect
            fullWidth
            value={theaterId}
            onChange={(val) => {
              setTheaterId(val);
              setScreen("Screen 1");
            }}
            options={THEATERS.map((t) => ({
              value: t.id,
              label: t.name,
              sublabel: t.address,
              meta: t.city,
            }))}
          />
        </div>
        <div>
          <label className="text-sm text-gray-300 block mb-1">Screen</label>
          <ModernSelect
            fullWidth
            value={screen}
            onChange={setScreen}
            options={Array.from(
              { length: getTheaterById(theaterId).screens },
              (_, i) => ({
                value: `Screen ${i + 1}`,
                label: `Screen ${i + 1}`,
              })
            )}
          />
        </div>
        <div>
          <label className="text-sm text-gray-300">Show Price ({currency})</label>
          <input
            type="number"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-full bg-[#1f1f26] border border-gray-700 rounded-md px-3 py-2"
          />
        </div>
        <div>
          <label className="text-sm text-gray-300">Add Date & Time</label>
          <div className="mt-1 flex gap-2">
            <input
              type="datetime-local"
              value={dateTimeInput}
              onChange={(e) => setDateTimeInput(e.target.value)}
              className="flex-1 bg-[#1f1f26] border border-gray-700 rounded-md px-3 py-2"
            />
            <button
              onClick={addDateTime}
              className="bg-[#F84565] hover:bg-[#D63854] px-3 rounded-md"
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {Object.keys(entries).length > 0 && (
        <div className="mt-6 max-w-3xl">
          <p className="text-sm text-gray-300 mb-2">Scheduled Times</p>
          <div className="space-y-2">
            {Object.entries(entries).map(([date, times]) => (
              <div key={date} className="bg-[#1f1f26] rounded-md p-3">
                <p className="text-sm font-medium">{date}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {times.map((t) => (
                    <span
                      key={t}
                      className="flex items-center gap-1 bg-[#F84565]/20 px-2 py-1 rounded text-xs"
                    >
                      {t}
                      <button onClick={() => removeEntry(date, t)}>
                        <XIcon className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        disabled={!canSubmit || submitting}
        onClick={submit}
        className="mt-8 bg-[#F84565] hover:bg-[#D63854] px-6 py-2 rounded-md font-medium disabled:opacity-50"
      >
        {submitting ? "Saving…" : "Add Show"}
      </button>
    </>
  );
};

export default AddShows;
