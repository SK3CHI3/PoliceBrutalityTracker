import { useState, useEffect } from 'react';
import { X, Save, Eye, Plus, Trash2, Upload, Image, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { NewsArticle, CreateNewsData, UpdateNewsData, useCreateNews, useUpdateNews } from '@/hooks/useNews';
import MarkdownRenderer from './MarkdownRenderer';
import { supabase } from '@/lib/supabase';

interface NewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  article?: NewsArticle | null;
  mode: 'create' | 'edit';
}

const categories = [
  'Breaking News',
  'Police Brutality',
  'Human Rights',
  'Legal Updates',
  'Community',
  'Investigation',
  'General'
];

const NewsModal = ({ isOpen, onClose, article, mode }: NewsModalProps) => {
  const { toast } = useToast();
  const createNews = useCreateNews();
  const updateNews = useUpdateNews();

  const [formData, setFormData] = useState<Partial<CreateNewsData>>({
    title: '',
    content: '',
    excerpt: '',
    featured_image_url: '',
    author: '',
    status: 'draft',
    category: '',
    tags: []
  });

  const [newTag, setNewTag] = useState('');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (article && mode === 'edit') {
      setFormData({
        title: article.title,
        content: article.content,
        excerpt: article.excerpt || '',
        featured_image_url: article.featured_image_url || '',
        author: article.author,
        status: article.status === 'archived' ? 'draft' : article.status,
        category: article.category || '',
        tags: article.tags || []
      });
    } else {
      setFormData({
        title: '',
        content: '',
        excerpt: '',
        featured_image_url: '',
        author: '',
        status: 'draft',
        category: '',
        tags: []
      });
    }
  }, [article, mode, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title || !formData.content || !formData.author) {
      toast({
        title: "Incomplete Information",
        description: "Please fill in title, content, and author.",
        variant: "destructive",
      });
      return;
    }

    try {
      if (mode === 'create') {
        await createNews.mutateAsync(formData as CreateNewsData);
        toast({
          title: "News Created",
          description: "News article has been created successfully.",
        });
      } else if (mode === 'edit' && article) {
        await updateNews.mutateAsync({ id: article.id, ...formData } as UpdateNewsData);
        toast({
          title: "News Updated",
          description: "News article has been updated successfully.",
        });
      }
      onClose();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save news article. Please try again.",
        variant: "destructive",
      });
    }
  };

  const addTag = () => {
    if (newTag.trim() && !formData.tags?.includes(newTag.trim())) {
      setFormData({
        ...formData,
        tags: [...(formData.tags || []), newTag.trim()]
      });
      setNewTag('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setFormData({
      ...formData,
      tags: formData.tags?.filter(tag => tag !== tagToRemove) || []
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Show preview immediately
      const reader = new FileReader();
      reader.onload = (e) => {
        setImagePreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);

      // Upload to Supabase Storage
      const fileExt = file.name.split('.').pop();
      const fileName = `news-${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `news/${fileName}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('case-photos')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        console.error('Error uploading image:', uploadError);
        toast({
          title: "Upload Failed",
          description: "Failed to upload image. Please try again.",
          variant: "destructive",
        });
        setImagePreview(null);
        setSelectedImage(null);
        return;
      }

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('case-photos')
        .getPublicUrl(filePath);

      setSelectedImage(file);
      setFormData({ ...formData, featured_image_url: publicUrl });
    }
  };

  const removeImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    setFormData({ ...formData, featured_image_url: '' });
  };

  if (!isOpen) return null;

  return (
    <div className="admin-scope fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <Card className="w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-xl font-bold">
            {mode === 'create' ? 'Create News Article' : 'Edit News Article'}
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </CardHeader>

        <CardContent>
          <div className="flex items-center gap-2 mb-4 p-1 bg-black/20 rounded-lg w-fit">
            <Button
              type="button"
              variant={!showPreview ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowPreview(false)}
              className="px-4"
            >
              <FileText className="w-4 h-4 mr-2" />
              Editor
            </Button>
            <Button
              type="button"
              variant={showPreview ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowPreview(true)}
              className="px-4"
            >
              <Eye className="w-4 h-4 mr-2" />
              Preview
            </Button>
          </div>

          {!showPreview ? (
            <form onSubmit={handleSubmit} className="space-y-6">
            {/* Title and Author */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Enter article title"
                  required
                />
              </div>
              <div>
                <Label htmlFor="author">Author *</Label>
                <Input
                  id="author"
                  value={formData.author || ''}
                  onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                  placeholder="Author name"
                  required
                />
              </div>
            </div>

            {/* Category and Status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Category</Label>
                <Select onValueChange={(value) => setFormData({ ...formData, category: value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
                <Select onValueChange={(value) => setFormData({ ...formData, status: value as 'draft' | 'published' })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Featured Image Upload */}
            <div>
              <Label>Featured Image</Label>
              <div className="space-y-4">
                {imagePreview ? (
                  <div className="relative">
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="w-full h-48 object-cover rounded-lg border"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="absolute top-2 right-2"
                      onClick={removeImage}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                    <Image className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                    <p className="text-sm text-gray-600 mb-2">Upload featured image</p>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      id="image-upload"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => document.getElementById('image-upload')?.click()}
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      Choose Image
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Excerpt */}
            <div>
              <Label htmlFor="excerpt">Excerpt</Label>
              <Textarea
                id="excerpt"
                value={formData.excerpt || ''}
                onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
                placeholder="Brief summary of the article..."
                rows={3}
              />
            </div>

            {/* Content */}
            <div>
              <Label htmlFor="content">Content *</Label>
              <Textarea
                id="content"
                value={formData.content || ''}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                placeholder="Write your article content here..."
                rows={10}
                required
              />
            </div>

            {/* Tags */}
            <div>
              <Label>Tags</Label>
              <div className="space-y-2">
                {formData.tags && formData.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {formData.tags.map((tag, index) => (
                      <div key={index} className="flex items-center bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm">
                        {tag}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="ml-1 h-4 w-4 p-0"
                          onClick={() => removeTag(tag)}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="Add a tag"
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  />
                  <Button type="button" variant="outline" onClick={addTag}>
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={createNews.isPending || updateNews.isPending}
                className="bg-red-600 hover:bg-red-700"
              >
                <Save className="w-4 h-4 mr-2" />
                {mode === 'create' ? 'Create Article' : 'Update Article'}
              </Button>
            </div>
          </form>
        ) : (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="bg-black/10 rounded-xl p-8 border border-white/5">
                <h1 className="text-3xl font-bold mb-4">{formData.title || 'Untitled Article'}</h1>
                <div className="flex items-center gap-4 text-sm text-gray-400 mb-8 pb-4 border-b border-white/5">
                  <span>By {formData.author || 'Unknown'}</span>
                  <span>{formData.category || 'No Category'}</span>
                </div>
                
                {imagePreview && (
                  <img src={imagePreview} alt="Preview" className="w-full h-64 object-cover rounded-xl mb-8" />
                )}

                <MarkdownRenderer content={formData.content || '_No content to preview_'} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowPreview(false)}>
                  Back to Editor
                </Button>
                <Button 
                  onClick={handleSubmit}
                  disabled={createNews.isPending || updateNews.isPending}
                  className="bg-red-600 hover:bg-red-700"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {mode === 'create' ? 'Create Article' : 'Update Article'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default NewsModal;
