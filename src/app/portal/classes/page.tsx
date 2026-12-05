import { redirect } from "next/navigation";

/** Classes are now booked through a plan on the booking page. */
export default function ClassesPage() {
  redirect("/portal/book");
}
