-- =========================================
-- 950 ENGINEERING LIBRARY
-- Supabase Database Setup
-- =========================================

-- 1. Admins table
CREATE TABLE IF NOT EXISTS public.admins (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Resources table
CREATE TABLE IF NOT EXISTS public.resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    author TEXT DEFAULT '',
    category TEXT NOT NULL,
    description TEXT DEFAULT '',
    file_path TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT valid_category CHECK (
        category IN (
            'stl',
            'books',
            'research',
            'design',
            'manufacturing'
        )
    )
);

-- 3. Enable Row Level Security
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;

-- 4. Remove old policies before recreating them
DROP POLICY IF EXISTS "Public can read resources"
ON public.resources;

DROP POLICY IF EXISTS "Admins can insert resources"
ON public.resources;

DROP POLICY IF EXISTS "Admins can update resources"
ON public.resources;

DROP POLICY IF EXISTS "Admins can delete resources"
ON public.resources;

DROP POLICY IF EXISTS "Admins can read admin records"
ON public.admins;

-- 5. Public can view library resources
CREATE POLICY "Public can read resources"
ON public.resources
FOR SELECT
TO anon, authenticated
USING (true);

-- 6. Admins can read their own admin record
CREATE POLICY "Admins can read admin records"
ON public.admins
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 7. Only admins can upload resource records
CREATE POLICY "Admins can insert resources"
ON public.resources
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- 8. Only admins can update resources
CREATE POLICY "Admins can update resources"
ON public.resources
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- 9. Only admins can delete resources
CREATE POLICY "Admins can delete resources"
ON public.resources
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- 10. Create public storage bucket
INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'library-files',
    'library-files',
    true,
    52428800,
    ARRAY[
        'application/sla',
        'model/stl',
        'application/octet-stream',
        'application/pdf'
    ]
)
ON CONFLICT (id)
DO UPDATE SET
    public = true,
    file_size_limit = 52428800,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 11. Remove old storage policies
DROP POLICY IF EXISTS "Public can read library files"
ON storage.objects;

DROP POLICY IF EXISTS "Admins can upload library files"
ON storage.objects;

DROP POLICY IF EXISTS "Admins can update library files"
ON storage.objects;

DROP POLICY IF EXISTS "Admins can delete library files"
ON storage.objects;

-- 12. Public can download library files
CREATE POLICY "Public can read library files"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'library-files');

-- 13. Only admins can upload files
CREATE POLICY "Admins can upload library files"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'library-files'
    AND EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- 14. Only admins can update files
CREATE POLICY "Admins can update library files"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'library-files'
    AND EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
)
WITH CHECK (
    bucket_id = 'library-files'
    AND EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- 15. Only admins can delete files
CREATE POLICY "Admins can delete library files"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'library-files'
    AND EXISTS (
        SELECT 1
        FROM public.admins
        WHERE user_id = auth.uid()
    )
);

-- =========================================
-- SETUP COMPLETED
-- =========================================
