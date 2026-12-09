-- The refund flow was removed: nothing will ever approve or withdraw an open
-- refund request again, so tickets it locked go back to usable.
UPDATE "Ticket" SET "status" = 'ISSUED', "refundId" = NULL WHERE "status" = 'REFUND_PENDING';
